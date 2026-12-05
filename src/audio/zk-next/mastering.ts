import type {PcmTake} from "./pcm";
export type MasterTarget="off"|"balanced"|"dynamic"|"loud";
export const MASTER_TARGETS={balanced:-14,dynamic:-16,loud:-11} as const;
export interface MasterReport {inputLufs:number|null;outputLufs:number|null;gainDb:number;peakLimited:boolean;estimatedPeakDbtp:number}
function validate(take:PcmTake){
  if(take.sampleRate!==48000||take.channels.length<1||take.channels.length>2||!take.channels.every(c=>c.length===take.channels[0].length))throw new Error("Master requiere PCM mono/estéreo a 48 kHz.");
}
function db(x:number){return 20*Math.log10(Math.max(x,1e-12));}
/** K-weighted integrated loudness with 400 ms blocks, 100 ms hops, absolute and relative gating.
 * Fixed 48 kHz, mono/stereo only. No certification against a reference meter.
 */
export function integratedLufs(take:PcmTake):number|null{
  validate(take);const frames=take.channels[0].length,hop=4800;
  if(frames<4*hop)return null;
  const energy=new Float64Array(Math.floor(frames/hop));
  for(const channel of take.channels){
    let x1=0,x2=0,y1=0,y2=0,hx1=0,hx2=0,hy1=0,hy2=0;
    for(let i=0;i<energy.length*hop;i++){
      const x=Number.isFinite(channel[i])?channel[i]:0;
      const y=1.53512485958697*x-2.69169618940638*x1+1.19839281085285*x2+1.69065929318241*y1-.73248077421585*y2;
      x2=x1;x1=x;y2=y1;y1=y;
      const h=y-2*hx1+hx2+1.99004745483398*hy1-.99007225036621*hy2;
      hx2=hx1;hx1=y;hy2=hy1;hy1=h;
      energy[Math.floor(i/hop)]+=h*h;
    }
  }
  const level=(e:number)=>-.691+10*Math.log10(Math.max(e,1e-24));
  const blocks:number[]=[];
  for(let i=0;i+3<energy.length;i++){
    const e=(energy[i]+energy[i+1]+energy[i+2]+energy[i+3])/(4*hop);
    if(level(e)>=-70)blocks.push(e);
  }
  if(!blocks.length)return null;
  const mean=blocks.reduce((a,b)=>a+b,0)/blocks.length;
  const relative=level(mean)-10,kept=blocks.filter(e=>level(e)>=relative);
  return kept.length?level(kept.reduce((a,b)=>a+b,0)/kept.length):null;
}
/**
 * Four-times oversampled peak estimate using a 16-tap windowed-sinc
 * interpolator. Not a certified BS.1770 reference true-peak meter.
 * Uses a cheap absolute upper bound to skip low-energy windows.
 */
export function estimateInterSamplePeak(take:PcmTake):number {
  validate(take);
  const phases=[.25,.5,.75].map(frac=>{
    const taps=Array.from({length:16},(_,k)=>{
      const x=k-7-frac;
      const sinc=Math.abs(x)<1e-12?1:Math.sin(Math.PI*x)/(Math.PI*x);
      return sinc*(.5+.5*Math.cos(Math.PI*x/8));
    });
    const sum=taps.reduce((a,b)=>a+b,0);
    return taps.map(t=>t/sum);
  });
  const bound=Math.max(...phases.map(p=>p.reduce((a,b)=>a+Math.abs(b),0)));
  let peak=0;
  for(const ch of take.channels)for(const v of ch)if(Number.isFinite(v))peak=Math.max(peak,Math.abs(v));
  if(!peak)return 0;
  for(const ch of take.channels){
    for(let i=-1;i<ch.length;i++){
      let max=0;
      for(let k=0;k<16;k++){const v=ch[i+k-7]??0;if(Number.isFinite(v))max=Math.max(max,Math.abs(v));}
      if(max*bound<=peak)continue;
      for(const taps of phases){
        let value=0;for(let k=0;k<16;k++){const v=ch[i+k-7]??0;value+=(Number.isFinite(v)?v:0)*taps[k];}
        peak=Math.max(peak,Math.abs(value));
      }
    }
  }
  return peak;
}
/** Linked compressor and gain staging with an estimated inter-sample ceiling.
 * Mutates only the freshly rendered mix, never source tracks. */
export function masterMix(take:PcmTake,target:Exclude<MasterTarget,"off">):MasterReport{
  validate(take);const desired=MASTER_TARGETS[target];if(!Number.isFinite(desired))throw new Error("Preset master inválido.");
  const inputLufs=integratedLufs(take);
  const threshold=target==="loud"?-18:target==="dynamic"?-10:-14;
  const ratio=target==="loud"?3:target==="dynamic"?1.4:2;
  const attack=Math.exp(-1/(48000*.012)),release=Math.exp(-1/(48000*.13));
  let env=0;
  for(let i=0;i<take.channels[0].length;i++){
    let instant=0;for(const ch of take.channels){if(!Number.isFinite(ch[i]))ch[i]=0;instant=Math.max(instant,Math.abs(ch[i]));}
    const coeff=instant>env?attack:release;env=coeff*env+(1-coeff)*instant;
    const over=Math.max(0,db(env)-threshold),gain=10**(-over*(1-1/ratio)/20);
    for(const ch of take.channels)ch[i]*=gain;
  }
  const measured=integratedLufs(take),wanted=measured===null?0:Math.max(-24,Math.min(18,desired-measured));
  const peak=estimateInterSamplePeak(take);
  const maxGain=peak>0?-1-db(peak):0;
  const gainDb=Math.min(wanted,maxGain),gain=10**(gainDb/20);
  for(const ch of take.channels)for(let i=0;i<ch.length;i++)ch[i]*=gain;
  return {inputLufs,outputLufs:integratedLufs(take),gainDb,peakLimited:wanted>maxGain+.01,estimatedPeakDbtp:db(peak*gain)};
}
