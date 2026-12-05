/*
 * Experimental dual-window delay-line pitch shifter. Fixed output sample count;
 * no formant preservation. Unvoiced frames return to a neutral delayed signal.
 */
class ZkPitchShift extends AudioWorkletProcessor {
  constructor(){
    super();
    this.size=Math.ceil(sampleRate*.10)+8;this.ring=new Float32Array(this.size);
    this.pos=0;this.phase=.25;this.ratio=1;this.targetRatio=1;
    this.span=sampleRate*.032;this.targetSpan=this.span;this.enabled=false;this.wet=0;
    this.speedMs=65;this.age=sampleRate;
    this.port.onmessage=({data})=>{
      if(data.type!=="target")return;
      this.enabled=data.enabled===true;
      this.targetRatio=Number.isFinite(data.ratio)?Math.max(.89,Math.min(1.123,data.ratio)):1;
      this.speedMs=Number.isFinite(data.speedMs)?Math.max(10,Math.min(250,data.speedMs)):65;
      if(Number.isFinite(data.frequency)&&data.frequency>=65&&data.frequency<=1100){
        const halfCycles=Math.max(1,Math.round(.016*data.frequency));
        this.targetSpan=Math.max(sampleRate*.018,Math.min(sampleRate*.050,2*halfCycles*sampleRate/data.frequency));
      }
      this.age=0;
    };
  }
  read(delay){
    const index=this.pos-delay;
    const lo=Math.floor(index),f=index-lo;
    const a=this.ring[(lo+this.size)%this.size],b=this.ring[(lo+1+this.size)%this.size];
    return a+(b-a)*f;
  }
  process(inputs,outputs){
    const input=inputs[0]?.[0], output=outputs[0]?.[0];if(!output)return true;
    const alpha=1-Math.exp(-1/(sampleRate*this.speedMs*.001));
    const fade=1-Math.exp(-1/(sampleRate*.012));
    const spanAlpha=1-Math.exp(-1/(sampleRate*.08));
    for(let i=0;i<output.length;i++){
      const raw=input?.[i]??0;const x=Number.isFinite(raw)?raw:0;
      this.ring[this.pos]=x;this.age++;
      const target=this.enabled&&this.age<sampleRate*.35?this.targetRatio:1;
      this.ratio+=(target-this.ratio)*alpha;
      this.span+=(this.targetSpan-this.span)*spanAlpha;
      this.wet+=((this.enabled?1:0)-this.wet)*fade;
      this.phase+=(1-this.ratio)/this.span;this.phase-=Math.floor(this.phase);
      const p=this.phase,q=(p+.5)%1,w=.5-.5*Math.cos(2*Math.PI*p);
      const base=sampleRate*.003;
      const shifted=this.read(base+p*this.span)*w+this.read(base+q*this.span)*(1-w);
      const neutral=this.read(base+this.span*.5);
      const blend=Math.min(1,Math.abs(this.ratio-1)*150);
      const corrected=neutral+(shifted-neutral)*blend;
      output[i]=x+(corrected-x)*this.wet;
      this.pos=(this.pos+1)%this.size;
    }
    return true;
  }
}
registerProcessor("zk-pitch-shift-v1",ZkPitchShift);
