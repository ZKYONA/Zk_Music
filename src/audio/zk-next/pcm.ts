/** Planar PCM, one Float32Array per channel. No lossy codec involved. */
export interface PcmTake { sampleRate: number; channels: Float32Array[] }
export function validatePcm(take: PcmTake): number {
  const {sampleRate, channels} = take;
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192000 || !Array.isArray(channels) || channels.length < 1 || channels.length > 2) throw new Error('PCM inválido');
  const n = channels[0].length;
  if (!channels.every(c => c instanceof Float32Array && c.length === n)) throw new Error('Canales PCM incompatibles');
  return n;
}
export function wav24(take: PcmTake): ArrayBuffer {
  const frames = validatePcm(take), ch = take.channels.length, size = frames * ch * 3, pad = size % 2;
  if (size + pad + 36 > 0xffffffff) throw new Error('WAV demasiado grande');
  const buf = new ArrayBuffer(44 + size + pad), v = new DataView(buf);
  const ascii = (at:number, s:string) => { for(let i=0;i<s.length;i++) v.setUint8(at+i,s.charCodeAt(i)); };
  ascii(0,'RIFF'); v.setUint32(4,36+size+pad,true); ascii(8,'WAVE'); ascii(12,'fmt ');
  v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,ch,true);
  v.setUint32(24,take.sampleRate,true); v.setUint32(28,take.sampleRate*ch*3,true); v.setUint16(32,ch*3,true); v.setUint16(34,24,true);
  ascii(36,'data'); v.setUint32(40,size,true);
  let p=44;
  for(let i=0;i<frames;i++) for(let c=0;c<ch;c++) {
    const raw = take.channels[c][i]; const s = Number.isFinite(raw) ? Math.max(-1,Math.min(1,raw)) : 0;
    const k = Math.round(s < 0 ? s*8388608 : s*8388607);
    v.setUint8(p++,k&255); v.setUint8(p++,(k>>8)&255); v.setUint8(p++,(k>>16)&255);
  }
  return buf;
}
export function wavBlob(take:PcmTake):Blob { return new Blob([wav24(take)],{type:'audio/wav'}); }
export interface MixTrack { take:PcmTake; gainDb?:number; offsetFrames?:number; pan?:number }
/** Offline stereo mix with optional peak attenuation, NOT a true-peak limiter. */
export function mixTracks(tracks:MixTrack[], ceilingDb=-1, minimumFrames=0):{take:PcmTake; peakBefore:number; attenuationDb:number} {
  if (!tracks.length) throw new Error('Sin pistas');
  if (!Number.isFinite(ceilingDb) || ceilingDb > 0 || ceilingDb < -60) throw new Error('Techo inválido');
  const sr = tracks[0].take.sampleRate;
  if(!Number.isSafeInteger(minimumFrames)||minimumFrames<0||minimumFrames>sr*300+1)throw new Error('Longitud de exportación inválida');
  let length=minimumFrames;
  for(const t of tracks){
    const n=validatePcm(t.take), off=t.offsetFrames??0, gain=t.gainDb??0, pan=t.pan??0;
    if(t.take.sampleRate!==sr || !Number.isSafeInteger(off) || off<0 || !Number.isFinite(gain) || gain>24 || gain< -120 || !Number.isFinite(pan) || Math.abs(pan)>1) throw new Error('Pista incompatible');
    length=Math.max(length,off+n);
  }
  if(length>sr*300+(minimumFrames>0?1:0) || length*8>128*1024*1024) throw new Error('Mezcla supera el límite de 5 minutos o 128 MiB');
  const channels=[new Float32Array(length),new Float32Array(length)];
  for(const t of tracks){
    const off=t.offsetFrames??0, g=10**((t.gainDb??0)/20),pan=t.pan??0;
    for(let c=0;c<2;c++) {const src=t.take.channels[c]??t.take.channels[0];const balance=c===0?1-Math.max(0,pan):1+Math.min(0,pan); for(let i=0;i<src.length;i++) if(Number.isFinite(src[i])) channels[c][off+i]+=src[i]*g*balance;}
  }
  let peak=0; for(const ch of channels) for(const x of ch) { if(!Number.isFinite(x)) throw new Error('Desbordamiento de mezcla'); peak=Math.max(peak,Math.abs(x)); }
  const ceiling=10**(ceilingDb/20), scale=peak>ceiling?ceiling/peak:1;
  if(scale<1) for(const ch of channels) for(let i=0;i<ch.length;i++) ch[i]*=scale;
  return {take:{sampleRate:sr,channels},peakBefore:peak,attenuationDb:20*Math.log10(scale)};
}

/** Attenuates only if necessary, preserving mono/stereo layout. Mutates the captured take. */
export function attenuatePeak(take:PcmTake, ceilingDb=-1):PcmTake {
  validatePcm(take);
  if (!Number.isFinite(ceilingDb) || ceilingDb>0 || ceilingDb< -60) throw new Error('Techo inválido');
  let peak=0;
  for (const channel of take.channels) for(let i=0;i<channel.length;i++){
    if(!Number.isFinite(channel[i])) channel[i]=0;
    peak=Math.max(peak,Math.abs(channel[i]));
  }
  const ceiling=10**(ceilingDb/20);
  if(peak>ceiling) for(const channel of take.channels) for(let i=0;i<channel.length;i++) channel[i]*=ceiling/peak;
  return take;
}

/** Peak envelope calculated directly from source PCM, without decoding an exported file. */
export function analyzePcm(take:PcmTake, points=96):{duration:number;peaks:number[]} {
  const frames=validatePcm(take);
  const count=Number.isFinite(points)?Math.max(24,Math.min(240,Math.floor(points))):96;
  const peaks=Array<number>(count).fill(0);
  for(let p=0;p<count;p++){
    const start=Math.floor(p*frames/count),end=Math.floor((p+1)*frames/count);
    let peak=0;
    for(const channel of take.channels)for(let i=start;i<end;i++){
      if(Number.isFinite(channel[i]))peak=Math.max(peak,Math.abs(channel[i]));
    }
    peaks[p]=Math.min(1,peak);
  }
  const max=Math.max(0.0001,...peaks);
  return {duration:frames/take.sampleRate,peaks:peaks.map(p=>p/max)};
}

export interface PitchEdit{start:number;end:number;semitones:number;sourceMidi:number}
export interface EditOptions {
  start: number; end: number; fadeIn: number; fadeOut: number; gainDb: number; normalize: boolean;
  noise?: {start:number;duration:number;reductionDb:number};
  harmony?: {semitones:number;mix:number;double:boolean};
  vocalAssist?: "natural"|"clean"|"punch";
  pitchEdits?: PitchEdit[];
}
/** Non-destructive trim, linear fades and gain with a -1 dBFS sample ceiling. */
export function editPcm(take:PcmTake, options:EditOptions):PcmTake {
  const frames=validatePcm(take), sr=take.sampleRate;
  const {start,end,fadeIn,fadeOut,gainDb,normalize}=options;
  if(![start,end,fadeIn,fadeOut,gainDb].every(Number.isFinite)||start<0||end<=start||fadeIn<0||fadeOut<0||gainDb< -36||gainDb>18)throw new Error("Ajustes de edición inválidos.");
  const first=Math.min(frames,Math.round(start*sr)), last=Math.min(frames,Math.round(end*sr)), length=last-first;
  if(length<1)throw new Error("Selecciona un fragmento de audio válido.");
  if(length*take.channels.length*4>128*1024*1024)throw new Error("La edición supera el límite de memoria.");
  const fi=Math.min(length,Math.round(fadeIn*sr)),fo=Math.min(length,Math.round(fadeOut*sr)),gain=10**(gainDb/20);
  let peak=0;
  const channels=take.channels.map(channel=>{
    const output=new Float32Array(length);
    for(let i=0;i<length;i++){
      const raw=channel[first+i], a=fi?Math.min(1,i/Math.max(1,fi-1)):1, b=fo?Math.min(1,(length-1-i)/Math.max(1,fo-1)):1;
      const value=(Number.isFinite(raw)?raw:0)*a*b*gain;
      output[i]=value;peak=Math.max(peak,Math.abs(value));
    }
    return output;
  });
  const ceiling=10**(-1/20);
  const scale=peak>0&&(normalize||peak>ceiling)?Math.min(normalize?10**(24/20):1,ceiling/peak):1;
  if(scale!==1)for(const ch of channels)for(let i=0;i<ch.length;i++)ch[i]*=scale;
  return {sampleRate:sr,channels};
}
export function pcmStats(take:PcmTake):{peakDb:number;rmsDb:number;duration:number}{
  const frames=validatePcm(take);let peak=0,sum=0;
  for(const ch of take.channels)for(const x of ch)if(Number.isFinite(x)){peak=Math.max(peak,Math.abs(x));sum+=x*x;}
  const db=(v:number)=>20*Math.log10(Math.max(v,1e-9));
  return {peakDb:db(peak),rmsDb:db(Math.sqrt(sum/Math.max(1,frames*take.channels.length))),duration:frames/take.sampleRate};
}
