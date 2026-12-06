/* AudioWorklet: copies audio in batches, passes no signal to its output. */
class ZkPcmCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const p=options.processorOptions;
    this.count=p.channels;this.paired=p.paired===true; this.limit=p.maxFrames; this.total=0; this.used=0; this.active=true;
    this.blockSize=4096; this.buffers=this.allocate();
    this.port.onmessage=e=>{if(e.data==='stop')this.finish();};
  }
  allocate(){return Array.from({length:this.count},()=>new Float32Array(this.blockSize));}
  flush(){
    if(!this.used)return;
    const data=this.used===this.blockSize?this.buffers:this.buffers.map(a=>a.slice(0,this.used));
    this.port.postMessage({type:'chunk',channels:data},data.map(a=>a.buffer));
    this.buffers=this.allocate();this.used=0;
  }
  finish(){if(!this.active)return;this.active=false;this.flush();this.port.postMessage({type:'done',frames:this.total});}
  process(inputs){
    if(!this.active)return false;
    const input=inputs[0];if(!input?.length)return true;
    const frames=input[0].length;
    for(let i=0;i<frames;i++){
      if(this.total>=this.limit){this.finish();return false;}
      if(this.paired){const wet=inputs[1];this.buffers[0][this.used]=input[0][i]??0;this.buffers[1][this.used]=wet?.[0]?.[i]??0;this.buffers[2][this.used]=(wet?.[1]??wet?.[0])?.[i]??0;}else for(let c=0;c<this.count;c++)this.buffers[c][this.used]=(input[c]??input[0])[i]??0;
      this.used++;this.total++;if(this.used===this.blockSize)this.flush();
    }
    if(this.total>=this.limit){this.finish();return false;}return true;
  }
}
registerProcessor('zk-pcm-capture-v1',ZkPcmCapture);
