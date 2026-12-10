import type {PcmTake} from "./pcm";
export type MasterTarget="off"|"balanced"|"dynamic"|"loud";
export const MASTER_TARGETS={balanced:-14,dynamic:-16,loud:-11} as const;
export interface MasterReport {inputLufs:number|null;outputLufs:number|null;gainDb:number;peakLimited:boolean;estimatedPeakDbtp:number;targetLufs:number;limiterReductionDb:number;stereo?:StereoSafety}
function validate(take:PcmTake){
  if(take.sampleRate!==48000||take.channels.length<1||take.channels.length>2||!take.channels.every(c=>c.length===take.channels[0].length))throw new Error("Master requiere PCM mono/estéreo a 48 kHz.");
}
function db(x:number){return 20*Math.log10(Math.max(x,1e-12));}
export interface StereoSafety{monoLossDb:number|null;lowMonoLossDb:number|null;badWindowPercent:number;activeWindows:number}
/** Relative mono fold-down energy, plus a low-frequency proxy and active
 * 100 ms cancellation windows. No automatic widening or phase correction.
 * Mono or quiet material is reported without inventing stereo information. */
export function measureStereoSafety(take:PcmTake):StereoSafety{
 validate(take);
 const neutral:StereoSafety={monoLossDb:null,lowMonoLossDb:null,badWindowPercent:0,activeWindows:0};
 if(take.channels.length!==2)return neutral;
 const [l,r]=take.channels,n=l.length,hop=4800,alpha=1-Math.exp(-2*Math.PI*120/48000);
 let lp=0,rp=0;
 const blocks:{energy:number;mono:number;low:number;lowMono:number;count:number}[]=[];
 for(let first=0;first<n;first+=hop){
  const last=Math.min(first+hop,n);let energy=0,mono=0,low=0,lowMono=0;
  for(let i=first;i<last;i++){
   const a=Number.isFinite(l[i])?l[i]:0,b=Number.isFinite(r[i])?r[i]:0;
   lp+=alpha*(a-lp);rp+=alpha*(b-rp);
   energy+=(a*a+b*b)*.5;mono+=((a+b)*.5)**2;
   low+=(lp*lp+rp*rp)*.5;lowMono+=((lp+rp)*.5)**2;
  }
  blocks.push({energy,mono,low,lowMono,count:last-first});
 }
 if(!blocks.length)return neutral;
 const peak=Math.max(...blocks.map(b=>b.energy/b.count)),threshold=Math.max(1e-7,peak*.01);
 const active=blocks.filter(b=>b.count>=2400&&b.energy/b.count>=threshold);
 if(!active.length)return neutral;
 const loss=(mono:number,energy:number)=>10*Math.log10(Math.max(1e-12,Math.min(1,mono/energy)));
 let energy=0,mono=0,low=0,lowMono=0,bad=0;
 for(const b of active){energy+=b.energy;mono+=b.mono;low+=b.low;lowMono+=b.lowMono;if(loss(b.mono,b.energy)<-6)bad++;}
 return {monoLossDb:loss(mono,energy),lowMonoLossDb:low>=energy*.03?loss(lowMono,low):null,badWindowPercent:100*bad/active.length,activeWindows:active.length};
}
/** Avoid selecting a technically louder candidate that introduces material
 * mono cancellation. Reports from older versions remain compatible. */
export function stereoSafetyAccepts(before:StereoSafety|undefined,after:StereoSafety|undefined):boolean{
 if(!before&&!after)return true;
 if(!after)return false;
 const valid=(s:StereoSafety)=>[s.monoLossDb,s.lowMonoLossDb].every(v=>v===null||Number.isFinite(v)&&v<=.001&&v>=-120.001)&&Number.isFinite(s.badWindowPercent)&&s.badWindowPercent>=0&&s.badWindowPercent<=100&&Number.isInteger(s.activeWindows)&&s.activeWindows>=0;
 if(!valid(after)||before&&!valid(before))return false;
 const worse=(a:number|null|undefined,b:number|null,limit:number)=>a!=null&&b===null||b!==null&&b<limit&&(a==null||b<a-1);
 return !worse(before?.monoLossDb,after.monoLossDb,-4.5)&&!worse(before?.lowMonoLossDb,after.lowMonoLossDb,-3)&&!(after.badWindowPercent>15&&after.badWindowPercent>(before?.badWindowPercent??0)+5);
}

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
/** Offline stereo-linked look-ahead gain envelope. Preserves sample alignment.
 * The pre-gain is bounded by the caller; ceiling is conservative sample peak,
 * followed by the separate intersample check. Uses 1 ms blocks, 5 ms anticipation. */
export function limitMasterPeaks(take:PcmTake,preGainDb:number,maxReductionDb:number):number{
 validate(take);
 if(!Number.isFinite(preGainDb)||preGainDb< -120||preGainDb>18||!Number.isFinite(maxReductionDb)||maxReductionDb<0||maxReductionDb>4)throw Error("Limitador de master inválido.");
 const frames=take.channels[0].length,hop=48,blocks=Math.ceil(frames/hop),peaks=new Float64Array(blocks),pre=10**(preGainDb/20),floor=10**(-maxReductionDb/20),ceiling=10**(-1.3/20),release=Math.exp(-.001/.075);
 for(const c of take.channels)for(let i=0;i<frames;i++)peaks[Math.floor(i/hop)]=Math.max(peaks[Math.floor(i/hop)],Math.abs(Number.isFinite(c[i])?c[i]:0)*pre);
 const goals=new Float64Array(blocks);
 for(let b=0;b<blocks;b++){let peak=0;for(let j=b;j<Math.min(blocks,b+6);j++)peak=Math.max(peak,peaks[j]);goals[b]=Math.max(floor,Math.min(1,ceiling/Math.max(peak,1e-12)));}
 let current=goals[0]??1,min=1;
 for(let b=0;b<blocks;b++){
  const target=goals[b],end=target<current?target:target+(current-target)*release,first=b*hop,last=Math.min(frames,first+hop);
  for(let i=first;i<last;i++){
   const g=current+(end-current)*(i-first+1)/(last-first);min=Math.min(min,g);
   for(const c of take.channels)c[i]=(Number.isFinite(c[i])?c[i]:0)*pre*g;
  }
  current=end;
 }
 return -db(min);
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
  const limitBudget=target==="loud"?4:target==="balanced"?2:1;
  // Do not sacrifice the entire song's volume because of a handful of peaks.
  // Never push the limiter beyond the preset's small reduction budget.
  let gainDb=Math.min(wanted,maxGain),limiterReductionDb=0,finalPeak:number;
  if(peak>0&&wanted>maxGain+.1){
    const preGain=Math.min(wanted,maxGain+limitBudget-.3);
    if(preGain>=-120&&preGain<=18){
      limiterReductionDb=limitMasterPeaks(take,preGain,limitBudget);
      const shapedPeak=estimateInterSamplePeak(take),guard=Math.min(0,shapedPeak>0?-1-db(shapedPeak):0);
      if(guard<0){const g=10**(guard/20);for(const ch of take.channels)for(let i=0;i<ch.length;i++)ch[i]*=g;}
      gainDb=preGain+guard;finalPeak=shapedPeak*10**(guard/20);
    }else{const g=10**(gainDb/20);for(const ch of take.channels)for(let i=0;i<ch.length;i++)ch[i]*=g;finalPeak=peak*g;}
  }else{const g=10**(gainDb/20);for(const ch of take.channels)for(let i=0;i<ch.length;i++)ch[i]*=g;finalPeak=peak*g;}
  return {inputLufs,outputLufs:integratedLufs(take),gainDb,peakLimited:wanted>maxGain+.01,estimatedPeakDbtp:db(finalPeak),targetLufs:desired,limiterReductionDb,stereo:measureStereoSafety(take)};
}

/** Technical checks, not a musical-quality score. */
export function reviewMaster(report:MasterReport):{status:"ready"|"review"|"unmeasurable";message:string;gap:number|null}{
 if(report.outputLufs===null)return {status:"unmeasurable",gap:null,message:"Audio demasiado breve o silencioso para medir sonoridad integrada. Revisa la grabación."};
 const gap=report.targetLufs-report.outputLufs;
 if(report.estimatedPeakDbtp>-.95)return {status:"review",gap,message:"Pico estimado por encima del techo. Revisa el master antes de exportar."};
 if(report.stereo&&((report.stereo.monoLossDb??0)<-4.5||(report.stereo.lowMonoLossDb??0)<-3||report.stereo.badWindowPercent>15))return {status:"review",gap,message:"Posible cancelación al escuchar en mono, especialmente si hay graves fuera de fase. Revisa el balance estéreo."};
 if(gap>1)return {status:"review",gap,message:"La mezcla queda por debajo del objetivo. Revisa transitorios y balance; no se fuerza más volumen a costa de la dinámica."};
 if(gap< -1)return {status:"review",gap,message:"Sonoridad por encima del objetivo. Revisa el nivel de entrada."};
 return {status:"ready",gap,message:"Sonoridad cerca del objetivo y techo de picos respetado. Escucha la canción antes de publicarla."};
}
