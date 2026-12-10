// Zero-latency parallel compression. Dry and compressed signals share the same sample clock.
export function createParallel(sr,amount=0){
 if(!Number.isFinite(sr)||sr<8000||sr>192000)throw new Error("Frecuencia inválida.");
 return {sr,mix:0,target:Math.max(0,Math.min(1,Number.isFinite(amount)?amount/100:0)),gain:1,attack:Math.exp(-1/(sr*.003)),release:Math.exp(-1/(sr*.12)),smooth:Math.exp(-1/(sr*.015))};
}
export function setParallel(state,amount){if(Number.isFinite(amount))state.target=Math.max(0,Math.min(1,amount/100));}
export function processParallel(input,output,s){
 const n=output[0]?.length??0,threshold=10**(-30/20),makeup=10**(9/20);
 let {mix,gain}=s;
 for(let i=0;i<n;i++){
  let peak=0;for(const ch of input){const x=ch[i]??0;if(Number.isFinite(x))peak=Math.max(peak,Math.abs(x));}
  const target=peak>threshold?(peak/threshold)**(-.875):1,a=target<gain?s.attack:s.release;gain=a*gain+(1-a)*target;
  mix=s.smooth*mix+(1-s.smooth)*s.target;
  for(let c=0;c<output.length;c++){const raw=input[c]?.[i]??0,x=Number.isFinite(raw)?raw:0;output[c][i]=x*(1-mix)+x*gain*makeup*mix;}
 }
 s.mix=mix;s.gain=gain;
}
if(typeof AudioWorkletProcessor!=="undefined"){
 class ZkParallel extends AudioWorkletProcessor{
  constructor(){super();this.state=createParallel(sampleRate);this.port.onmessage=e=>setParallel(this.state,e.data?.amount);}
  process(inputs,outputs){processParallel(inputs[0]??[],outputs[0]??[],this.state);return true;}
 }
 registerProcessor("zk-parallel-vocal",ZkParallel);
}
