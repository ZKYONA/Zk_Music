import {chooseSample} from "./sampleSelection";
import {sampleExpression} from "./instrumentExpression";
import {loadInstruments} from "./instrumentLoader";
import type {RecordedInstrument,MelodyVoice,InstrumentSample} from "./sequencer";
export class PianoAudition{
 private context:AudioContext|null=null;
 private output:GainNode|null=null;
 private generation=0;
 private sampleCounters=new Map<string,number>();
 private voices=new Set<AudioScheduledSourceNode>();
 private buffers=new WeakMap<InstrumentSample,AudioBuffer>();
 async play(note:number,velocity:number,instrument:RecordedInstrument|undefined,voice:MelodyVoice,level:number,sampleId?:string,sampleIds?:string[]){
  if(!Number.isInteger(note)||note<0||note>127||!Number.isFinite(velocity)||!Number.isFinite(level))return;
  if(!this.context){this.context=new AudioContext();this.output=this.context.createGain();this.output.gain.value=.34;const comp=this.context.createDynamicsCompressor();this.output.connect(comp).connect(this.context.destination);}
  const ctx=this.context,output=this.output!,generation=this.generation;
  await ctx.resume();
  const bank=instrument?(await loadInstruments([instrument],sampleId,sampleIds))[instrument]:undefined;
  if(generation!==this.generation||ctx.state==="closed")return;
  if(instrument&&!bank?.length)throw new Error("Instrumento no disponible.");
  while(this.voices.size>=12){const oldest=this.voices.values().next().value;if(!oldest)break;this.voices.delete(oldest);try{oldest.stop();}catch{}}
  const v=Math.max(0,Math.min(1,velocity)),sample=bank?.length?chooseSample(bank,note,v,this.sampleCounters,instrument+":"+(sampleId??"")+":"+(sampleIds??[]).join(",")):undefined;
  const start=ctx.currentTime,amp=ctx.createGain(),expression=instrument?sampleExpression(instrument,v,sample):null,gain=(expression?.gain??v)*Math.max(0,Math.min(1,level/100));
  let source:AudioScheduledSourceNode,seconds:number,attack=.006;
  if(sample){
   let buffer=this.buffers.get(sample);
   if(!buffer){buffer=ctx.createBuffer(sample.channels.length,sample.channels[0].length,48000);sample.channels.forEach((c,i)=>buffer!.getChannelData(i).set(c));this.buffers.set(sample,buffer);}
   const node=ctx.createBufferSource(),rate=2**((note-sample.root)/12);node.buffer=buffer;node.playbackRate.value=rate;source=node;
   seconds=Math.min(1.5,buffer.duration/rate);attack=expression?.attack??.005;
  }else{
   const node=ctx.createOscillator();node.type=voice==="soft"?"sine":voice==="pluck"?"triangle":"triangle";node.frequency.value=440*2**((note-69)/12);source=node;seconds=voice==="pluck"?.45:.8;attack=voice==="soft"?.025:.005;
  }
  const a=Math.min(attack,seconds*.2),end=start+seconds;
  amp.gain.setValueAtTime(0,start);amp.gain.linearRampToValueAtTime(gain,start+a);amp.gain.setValueAtTime(gain,start+Math.max(a,seconds*.55));amp.gain.linearRampToValueAtTime(0,end);
  const extra:AudioNode[]=[];
  if(expression&&expression.blend>0){const filter=ctx.createBiquadFilter(),dry=ctx.createGain(),wet=ctx.createGain();filter.type="lowpass";filter.frequency.value=Math.min(expression.cutoff,ctx.sampleRate*.45);filter.Q.value=.1;dry.gain.value=1-expression.blend;wet.gain.value=expression.blend;source.connect(dry).connect(amp);source.connect(filter).connect(wet).connect(amp);extra.push(filter,dry,wet);}else source.connect(amp);
  amp.connect(output);this.voices.add(source);
  source.onended=()=>{this.voices.delete(source);source.disconnect();amp.disconnect();for(const node of extra)node.disconnect();};
  source.start(start);source.stop(end);
 }
 stop(){this.generation++;this.sampleCounters.clear();for(const source of this.voices)try{source.stop();}catch{}this.voices.clear();}
 dispose(){this.stop();if(this.context)void this.context.close().catch(()=>{});this.context=null;this.output=null;this.buffers=new WeakMap();}
}
