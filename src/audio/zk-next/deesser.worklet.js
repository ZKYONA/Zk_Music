/* Dynamic split-band attenuation. Bypass is transparent; no look-ahead. */
class ZkDeesser extends AudioWorkletProcessor {
 static get parameterDescriptors(){return [{name:"amount",defaultValue:0,minValue:0,maxValue:12,automationRate:"k-rate"}];}
 constructor(){
  super();const w=2*Math.PI*Math.min(6500,sampleRate*.2)/sampleRate,alpha=Math.sin(w)/(2*1.1),a0=1+alpha;
  this.b0=alpha/a0;this.b2=-alpha/a0;this.a1=-2*Math.cos(w)/a0;this.a2=(1-alpha)/a0;
  this.x1=0;this.x2=0;this.y1=0;this.y2=0;this.band=0;this.full=0;this.reduction=0;
  this.attack=Math.exp(-1/(sampleRate*.004));this.release=Math.exp(-1/(sampleRate*.065));
 }
 process(inputs,outputs,parameters){
  const input=inputs[0]?.[0],out=outputs[0]?.[0];if(!out)return true;
  const amount=parameters.amount[0];
  for(let i=0;i<out.length;i++){
   const sample=input?.[i]??0,x=Number.isFinite(sample)?sample:0;
   const band=this.b0*x+this.b2*this.x2-this.a1*this.y1-this.a2*this.y2;
   this.x2=this.x1;this.x1=x;this.y2=this.y1;this.y1=band;
   const b=band*band,f=x*x;
   const be=b>this.band?this.attack:this.release,fe=f>this.full?this.attack:this.release;
   this.band=be*this.band+(1-be)*b;this.full=fe*this.full+(1-fe)*f;
   const ratio=Math.sqrt(this.band/Math.max(1e-10,this.full)),level=Math.sqrt(this.band);
   const activity=Math.max(0,Math.min(1,(ratio-.22)/.48))*Math.max(0,Math.min(1,(level-.008)/.035));
   const wanted=amount*activity,coeff=wanted>this.reduction?this.attack:this.release;
   this.reduction=coeff*this.reduction+(1-coeff)*wanted;
   out[i]=amount===0?x:x-band*(1-10**(-this.reduction/20));
  }
  return true;
 }
}
registerProcessor("zk-deesser-v1",ZkDeesser);
