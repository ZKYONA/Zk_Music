import {stereoMetrics,logSpectrum,type MixAnalysis} from "./mixAnalysis";
import {audibleTracks,groupGainDb,type GroupMixer} from "./groupMixer.ts";
import {MAX_TRACKS,MAX_PROJECT_BYTES,MAX_PCM_BYTES} from "./studioLimits.ts";
import {fxEnabled} from "./track-fx.worklet.js";
import fxUrl from "./track-fx.worklet.js?url&no-inline";
import {samplePeakDb} from "./meters";
import {automationAt,validateAutomation} from "./automation";
import compressorUrl from "./track-compressor.worklet.js?url&no-inline";
import {eqCoefficients} from "./trackEq";
import {clipRange,fadeEnvelope,envelopeAt} from "./clips";
import type {StudioTrack} from "./mixClient";

interface Voice { source:AudioBufferSourceNode; gain:GainNode; left:GainNode; right:GainNode; nodes:AudioNode[]; meters:[AnalyserNode,AnalyserNode] }
/** Schedules all sources on one audio clock. Preview is pre-master, with fixed headroom. */
export class MixTransport {
  private context:AudioContext|null=null;
  private master:GainNode|null=null;
  private masterMeters:[AnalyserNode,AnalyserNode]|null=null;
  private analysisTime:[Float32Array<ArrayBuffer>,Float32Array<ArrayBuffer>]=[new Float32Array(4096),new Float32Array(4096)];
  private analysisFreq:[Float32Array<ArrayBuffer>,Float32Array<ArrayBuffer>]=[new Float32Array(2048),new Float32Array(2048)];
  private voices=new Map<string,Voice>();
  private buffers=new Map<Blob,AudioBuffer>();
  private compressorModule:Promise<void>|null=null;
  private fxModule:Promise<void>|null=null;
  private meterBuffer=new Float32Array(1024);
  private generation=0;
  private anchor=0;
  private position=0;
  private duration=0;
  private running=false;

  get playing(){return this.running;}
  get endTime(){return this.duration;}
  get time(){return this.running&&this.context?Math.min(this.duration,Math.max(this.position,this.position+this.context.currentTime-this.anchor)):this.position;}

  readMeters():Record<string,number>{
    const result:Record<string,number>=Object.create(null);
    if(!this.running)return result;
    for(const [id,v] of this.voices){let peak=-90;for(const meter of v.meters){meter.getFloatTimeDomainData(this.meterBuffer);peak=Math.max(peak,samplePeakDb([this.meterBuffer]));}result[id]=peak;}
    return result;
  }
  readAnalysis():MixAnalysis|null{
    if(!this.running||!this.context||!this.masterMeters)return null;
    for(let i=0;i<2;i++){this.masterMeters[i].getFloatTimeDomainData(this.analysisTime[i]);this.masterMeters[i].getFloatFrequencyData(this.analysisFreq[i]);}
    return {...stereoMetrics(...this.analysisTime),...logSpectrum(...this.analysisFreq,this.context.sampleRate)};
  }
  private clear(){
    for(const v of this.voices.values()){
      try{v.source.stop();}catch{}
      for(const n of v.nodes){n.disconnect();if(typeof AudioWorkletNode!=="undefined"&&n instanceof AudioWorkletNode)n.port.close();}
    }
    this.voices.clear();
  }
  async play(tracks:StudioTrack[],from:number,groups:GroupMixer={}):Promise<boolean>{
    this.pause();
    const token=this.generation;
    if(!tracks.length)throw new Error("Añade pistas para reproducir.");
    if(tracks.length>MAX_TRACKS||tracks.reduce((n,t)=>n+t.blob.size,0)>MAX_PROJECT_BYTES)throw new Error("El proyecto supera el límite de memoria.");
    const ctx=this.context??(this.context=new AudioContext({latencyHint:"interactive",sampleRate:48000}));
    if(!this.master){
      this.master=ctx.createGain();
      // Preview headroom is separate from offline export.
      this.master.gain.value=.7;
      const compressor=ctx.createDynamicsCompressor();
      compressor.threshold.value=-3;compressor.knee.value=0;compressor.ratio.value=20;compressor.attack.value=.003;compressor.release.value=.08;
      this.master.connect(compressor).connect(ctx.destination);
      // Non-audible tap before preview protection; no signal is duplicated into the output.
      const splitter=ctx.createChannelSplitter(2),silent=ctx.createGain();silent.gain.value=0;
      this.masterMeters=[ctx.createAnalyser(),ctx.createAnalyser()];
      this.master.connect(splitter);
      this.masterMeters.forEach((meter,i)=>{meter.fftSize=4096;meter.smoothingTimeConstant=.7;splitter.connect(meter,i);meter.connect(silent);});
      silent.connect(ctx.destination);
    }
    await ctx.resume();
    if(token!==this.generation)return false;
    if(tracks.some(t=>t.compressor)){
      this.compressorModule??=ctx.audioWorklet.addModule(compressorUrl).catch(e=>{this.compressorModule=null;throw e;});
      await this.compressorModule;if(token!==this.generation)return false;
    }
    if(tracks.some(t=>fxEnabled(t.fx))){
      this.fxModule??=ctx.audioWorklet.addModule(fxUrl).catch(e=>{this.fxModule=null;throw e;});
      await this.fxModule;if(token!==this.generation)return false;
    }
    const wanted=new Set(tracks.map(t=>t.blob));
    for(const b of this.buffers.keys())if(!wanted.has(b))this.buffers.delete(b);
    // Repeated and split clips share decoded source buffers, not independent PCM copies.
    let bytes=0;
    const counted=new Set<Blob>();
    try{
      for(const t of tracks){
        let b=this.buffers.get(t.blob);
        if(!b){b=await ctx.decodeAudioData(await t.blob.arrayBuffer());if(token!==this.generation)return false;}
        if(!counted.has(t.blob)){bytes+=b.length*b.numberOfChannels*4;counted.add(t.blob);}
        if(bytes>MAX_PCM_BYTES||clipRange(t,b.duration,b.sampleRate).length+t.offset>300.01)throw new Error("La reproducción supera los límites de 5 minutos o 128 MiB PCM.");
        this.buffers.set(t.blob,b);
      }
    }catch(e){if(token===this.generation)this.buffers.clear();throw e;}
    this.duration=Math.max(...tracks.map(t=>{const b=this.buffers.get(t.blob)!;return t.offset+clipRange(t,b.duration,b.sampleRate).length;}));
    this.position=Math.max(0,Math.min(this.duration,from));
    if(this.position>=this.duration)this.position=0;
    this.anchor=ctx.currentTime+.04;
    try{
      for(const t of tracks){
        const buffer=this.buffers.get(t.blob)!;
        const range=clipRange(t,buffer.duration,buffer.sampleRate);
        const offset=Math.max(0,this.position-t.offset);
        if(offset>=range.length)continue;
        const source=ctx.createBufferSource();source.buffer=buffer;
        const gain=ctx.createGain(),fade=ctx.createGain();const left=ctx.createGain(),right=ctx.createGain();
        const merger=ctx.createChannelMerger(2);
        const nodes:AudioNode[]=[source,fade,gain,left,right,merger];
        source.connect(fade);
        let tail:AudioNode=fade;
        for(const {a,b} of eqCoefficients(t.eq,ctx.sampleRate)){const filter=ctx.createIIRFilter(b,a);tail.connect(filter);tail=filter;nodes.push(filter);}
        if(t.compressor){const count=Math.min(2,buffer.numberOfChannels);const dynamics=new AudioWorkletNode(ctx,"zk-track-compressor",{numberOfInputs:1,numberOfOutputs:1,channelCount:count,channelCountMode:"explicit",channelInterpretation:"discrete",outputChannelCount:[count],processorOptions:t.compressor});tail.connect(dynamics);tail=dynamics;nodes.push(dynamics);}
        const startAt=this.anchor+Math.max(0,t.offset-this.position);
        if(t.fx&&fxEnabled(t.fx)){
          const count=Math.min(2,buffer.numberOfChannels),effect=new AudioWorkletNode(ctx,"zk-track-fx",{numberOfInputs:1,numberOfOutputs:1,channelCount:count,channelCountMode:"explicit",channelInterpretation:"discrete",outputChannelCount:[count],processorOptions:{fx:t.fx,channels:count}});
          const gate=ctx.createGain(),end=startAt+range.length-offset,fade=Math.min(.005,range.length-offset);
          gate.gain.setValueAtTime(1,startAt);gate.gain.setValueAtTime(1,end-fade);gate.gain.linearRampToValueAtTime(0,end);
          tail.connect(effect).connect(gate);tail=gate;nodes.push(effect,gate);
        }
        const automation=ctx.createGain();tail.connect(automation).connect(gain);nodes.push(automation);
        if(t.automation){if(!validateAutomation(t.automation))throw new Error("Automatización inválida.");automation.gain.setValueAtTime(automationAt(t.automation,offset/range.length),startAt);for(const p of t.automation){const time=p.position*range.length;if(time>offset)automation.gain.linearRampToValueAtTime(p.gain,startAt+time-offset);}}
        const envelope=fadeEnvelope(range.length,t.fadeIn,t.fadeOut);
        fade.gain.setValueAtTime(envelopeAt(envelope,offset),startAt);
        for(const point of envelope)if(point.time>offset)fade.gain.linearRampToValueAtTime(point.value,startAt+point.time-offset);
        if(buffer.numberOfChannels===1){gain.connect(left);gain.connect(right);}
        else{const split=ctx.createChannelSplitter(buffer.numberOfChannels);gain.connect(split);split.connect(left,0);split.connect(right,1);nodes.push(split);}
        const meters:[AnalyserNode,AnalyserNode]=[ctx.createAnalyser(),ctx.createAnalyser()];
        for(const meter of meters)meter.fftSize=1024;
        left.connect(meters[0]).connect(merger,0,0);right.connect(meters[1]).connect(merger,0,1);merger.connect(this.master);nodes.push(...meters);
        this.voices.set(t.id,{source,gain,left,right,nodes,meters});
        source.start(startAt,range.first/buffer.sampleRate+offset,range.length-offset);
      }
      this.running=true;this.update(tracks,groups,true);return true;
    }catch(error){this.pause();throw error;}
  }
  update(tracks:StudioTrack[],groups:GroupMixer={},immediate=false){
    const ctx=this.context;if(!ctx)return;
    const audible=new Set(audibleTracks(tracks,groups).map(t=>t.id));
    for(const t of tracks){
      const v=this.voices.get(t.id);if(!v)continue;
      const value=audible.has(t.id)?10**((t.gainDb+groupGainDb(t,groups))/20):0;
      const set=(p:AudioParam,x:number)=>immediate?p.setValueAtTime(x,ctx.currentTime):p.setTargetAtTime(x,ctx.currentTime,.015);
      set(v.gain.gain,value);set(v.left.gain,1-Math.max(0,t.pan));set(v.right.gain,1+Math.min(0,t.pan));
    }
  }
  pause(){this.position=this.time;this.running=false;this.generation++;this.clear();}
  stop(){this.pause();this.position=0;}
  seek(seconds:number){this.pause();this.position=Math.max(0,seconds);}
  dispose(){this.stop();this.buffers.clear();const ctx=this.context;this.context=null;this.master=null;this.masterMeters=null;this.compressorModule=null;this.fxModule=null;if(ctx&&ctx.state!=="closed")void ctx.close().catch(()=>{});}
}
