// Shared clip-bounded effects for live and offline audio. No external DSP dependencies.
export const DEFAULT_FX={reverb:.16,roomMs:220,echo:0,delayMs:250,feedback:.32,saturation:0,chorus:0,chorusRate:.8,chorusDepth:3,limiter:0,wetDuck:0,phraseEcho:0,wetTone:0};
export function validFx(f){
 return !!f&&typeof f==="object"&&[f.reverb,f.roomMs,f.echo,f.delayMs,f.feedback,f.saturation].every(Number.isFinite)&&f.reverb>=0&&f.reverb<=1&&f.roomMs>=50&&f.roomMs<=500&&f.echo>=0&&f.echo<=1&&f.delayMs>=40&&f.delayMs<=800&&f.feedback>=0&&f.feedback<=.75&&f.saturation>=0&&f.saturation<=1&&[["chorus",0,1],["chorusRate",.1,4],["chorusDepth",1,8],["limiter",0,1],["wetDuck",0,1],["phraseEcho",0,1],["wetTone",0,1]].every(([key,min,max])=>f[key]===undefined||(Number.isFinite(f[key])&&f[key]>=min&&f[key]<=max));
}
export function fxEnabled(f){return !!f&&!!(f.reverb||f.echo||f.saturation||f.chorus||f.limiter||f.phraseEcho);}
export function createFx(f,sr,count){
 if(!validFx(f)||!Number.isFinite(sr)||sr<8000||sr>192000||![1,2].includes(count))throw new Error("Efectos inválidos.");
 f={...DEFAULT_FX,...f};
 const delay=Math.max(1,Math.round(sr*f.delayMs/1000));
 const lanes=Array.from({length:count},(_,c)=>{
  const taps=[.19,.31,.43,.61,.79,.97].map((x,i)=>Math.max(1,Math.round(sr*f.roomMs/1000*x*(c===1&&i%2?1.045:1))));
  return {echo:new Float32Array(delay),room:new Float32Array(Math.max(...taps)+1),taps,ep:0,rp:0,damp:0,mod:new Float32Array(Math.ceil(sr*.035)+2),mp:0,phase:c*Math.PI*.5,throwRing:f.phraseEcho?new Float32Array(delay):null,tp:0,throwLow:0,wetLow:0,wetHigh:0};
 });
 return {f:{...f},lanes,sr,limiterGain:1,wetEnvelope:0,wetBuffer:new Float32Array(1024),wetAttack:Math.exp(-1/(sr*.008)),wetRelease:Math.exp(-1/(sr*.12)),throwBuffer:new Float32Array(1024),throwEnvelope:0,throwActive:0,throwQuiet:0,throwEligible:false,throwGain:0,throwAttack:Math.exp(-1/(sr*.004)),throwRelease:Math.exp(-1/(sr*.022)),throwSmooth:Math.exp(-1/(sr*.008)),throwCut:1-Math.exp(-2*Math.PI*4200/sr),throwDelay:delay,wetLowCoef:1-Math.exp(-2*Math.PI*180/sr),wetHighCoef:1-Math.exp(-2*Math.PI*4800/sr)};
}
/** One stereo-linked detector, evaluated before any in-place writes.
 * Chunk large offline renders to avoid allocating a song-length envelope.
 * Only wet returns are ducked; dry gain and feedback remain bounded. */
export function processFx(input,output,state){
 const n=output[0]?.length??0;
 const duck=state.f.wetDuck&&(state.f.echo||state.f.reverb),phrase=state.f.phraseEcho;
 if(!duck&&!phrase){processFxCore(input,output,state);return;}
 const {wetBuffer,wetAttack,wetRelease,throwBuffer,sr}=state;
 for(let at=0;at<n;at+=wetBuffer.length){
  const count=Math.min(wetBuffer.length,n-at);
  let envelope=state.wetEnvelope;
  for(let i=0;i<count;i++){
   let peak=0;for(const channel of input){const x=channel[at+i]??0;if(Number.isFinite(x))peak=Math.max(peak,Math.abs(x));}
   const coef=peak>envelope?wetAttack:wetRelease;
   envelope=coef*envelope+(1-coef)*peak;
   const activity=Math.max(0,Math.min(1,(envelope-.012)/.088));
   wetBuffer[i]=duck?1-state.f.wetDuck*activity:1;
   if(phrase)throwBuffer[i]=phraseGate(state,peak);
  }
  state.wetEnvelope=envelope;
  if(at===0&&count===n)processFxCore(input,output,state,wetBuffer,phrase?throwBuffer:undefined);
  else processFxCore(input.map(c=>c.subarray(at,at+count)),output.map(c=>c.subarray(at,at+count)),state,wetBuffer,phrase?throwBuffer:undefined);
 }
}
/** Causal energy-gated single repeat. Require a sustained active phrase
 * and a quiet interval; play only a short delayed portion near its end.
 * A new onset cancels the throw. No word or section recognition. */
function phraseGate(state,peak){
 const {sr,throwDelay}=state;
 let env=state.throwEnvelope;
 const coef=peak>env?state.throwAttack:state.throwRelease;
 env=coef*env+(1-coef)*peak;
 state.throwEnvelope=env;
 if(env>=.025||(state.throwActive>0&&env>.012)){
  state.throwActive=Math.min(sr,state.throwActive+1);state.throwQuiet=0;state.throwEligible=false;
 }else{
  if(state.throwActive>0){state.throwEligible=state.throwActive>=Math.round(sr*.12);state.throwActive=0;}
  state.throwQuiet=Math.min(sr*2,state.throwQuiet+1);
 }
 const start=Math.max(Math.round(sr*.06),throwDelay-Math.round(sr*.16));
 const end=throwDelay+Math.round(sr*.015);
 const eligible=state.throwEligible&&state.throwQuiet>=start&&state.throwQuiet<end&&env<.012&&peak<.025;
 const target=eligible?1:0;
 // Fast suppression when a new syllable arrives; smooth restoration.
 const a=target<state.throwGain?state.throwAttack:state.throwSmooth;
 state.throwGain=a*state.throwGain+(1-a)*target;
 return state.throwGain;
}
function processFxCore(input,output,state,wet,throws){
 const {f,lanes,sr}=state,n=output[0]?.length??0;
 for(let c=0;c<output.length;c++){
  const lane=lanes[c],src=input[c],dest=output[c];if(!lane){dest.fill(0);continue;}
  const {echo,room,taps,mod}=lane;let {ep,rp,damp,mp,phase,tp,throwLow,wetLow,wetHigh}=lane;
  for(let i=0;i<n;i++){
   const raw=src?.[i]??0,x=Number.isFinite(raw)?raw:0;
   // Parallel soft clipping; blend preserves the dry path at zero drive.
   const y=f.saturation?x*(1-f.saturation)+Math.tanh(x*(1+4*f.saturation))*f.saturation:x;
   let signal=y;
   if(f.chorus){
    const offset=sr*(.016+f.chorusDepth*.001*Math.sin(phase));
    const pos=(mp+mod.length-offset)%mod.length,lo=Math.floor(pos),frac=pos-lo;
    const wet=mod[lo]*(1-frac)+mod[(lo+1)%mod.length]*frac;
    mod[mp]=y;if(++mp===mod.length)mp=0;
    phase=(phase+2*Math.PI*f.chorusRate/sr)%(2*Math.PI);
    signal=y*(1-f.chorus*.45)+wet*f.chorus*.55;
   }
   let e=0,r=0;
   if(f.echo){e=echo[ep];echo[ep]=Math.max(-8,Math.min(8,signal+e*f.feedback));if(++ep===echo.length)ep=0;}
   const wetGain=wet?.[i]??1;
   const dry=signal*(1-f.echo*.5)+e*f.echo*.65*wetGain;
   if(f.reverb){for(const tap of taps)r+=room[(rp+room.length-tap)%room.length];r/=taps.length;damp+=.2*(r-damp);room[rp]=Math.max(-8,Math.min(8,dry+damp*.62));if(++rp===room.length)rp=0;}
   let extra=0;
   if(lane.throwRing){const ring=lane.throwRing,delayed=ring[tp];throwLow+=state.throwCut*(x-throwLow);ring[tp]=Math.max(-1,Math.min(1,throwLow));if(++tp===ring.length)tp=0;extra=delayed*f.phraseEcho*.55*(throws?.[i]??0);}
   if(f.wetTone){
    // Shape only the audible wet contribution. The direct signal and
    // feedback histories remain identical to the original effect.
    const direct=signal*(1-f.echo*.5)*(1-f.reverb*.5);
    const returns=e*f.echo*.65*wetGain*(1-f.reverb*.5)+r*f.reverb*.85*wetGain+extra;
    wetLow+=state.wetLowCoef*(returns-wetLow);
    wetHigh+=state.wetHighCoef*((returns-wetLow)-wetHigh);
    dest[i]=direct+returns*(1-f.wetTone)+wetHigh*f.wetTone;
   }else dest[i]=dry*(1-f.reverb*.5)+r*f.reverb*.85*wetGain+extra;
  }
  Object.assign(lane,{ep,rp,damp,mp,phase,tp,throwLow,wetLow,wetHigh});
 }
 if(f.limiter){
  // Stereo-linked instantaneous sample-peak protection, with smooth release.
  const ceiling=10**((-1-5*f.limiter)/20),release=Math.exp(-1/(sr*.08));let g=state.limiterGain;
  for(let i=0;i<n;i++){let peak=0;for(const c of output)peak=Math.max(peak,Math.abs(c[i]));const target=peak>ceiling?ceiling/peak:1;g=target<g?target:Math.min(target,release*g+(1-release)*target);for(const c of output)c[i]*=g;}
  state.limiterGain=g;
 }
}
export function applyTrackFx(channels,sr,fx){
 if(!fx)return;
 if(!validFx(fx))throw new Error("Efectos inválidos.");
 if(!fxEnabled(fx))return;
 processFx(channels,channels,createFx(fx,sr,channels.length));
 // Effects are confined to the clip. A short fade avoids clicks at its boundary.
 const n=channels[0].length,fade=Math.min(n,Math.max(1,Math.round(sr*.005)));
 for(const c of channels)for(let i=0;i<fade;i++)c[n-fade+i]*=(fade-i-1)/Math.max(1,fade-1);
}
if(typeof AudioWorkletProcessor!=="undefined"){
 class ZkTrackFx extends AudioWorkletProcessor{
  constructor(options){super();this.state=createFx(options.processorOptions.fx,sampleRate,options.processorOptions.channels);}
  process(inputs,outputs){processFx(inputs[0]??[],outputs[0]??[],this.state);return true;}
 }
 registerProcessor("zk-track-fx",ZkTrackFx);
}
