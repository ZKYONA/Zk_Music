import type {PcmTake} from './pcm';
import workletUrl from './pcm.worklet.js?url&no-inline';
export interface Capture { result:Promise<CapturedPcm>; stop(reason?:string):Promise<CapturedPcm>; abort():void }
export interface CapturedPcm extends PcmTake { interrupted?:string }
const registered=new WeakMap<AudioContext,Promise<void>>();
async function ensureWorklet(ctx:AudioContext){
  let task=registered.get(ctx);
  if(!task){task=ctx.audioWorklet.addModule(workletUrl);registered.set(ctx,task);}
  try{await task;}catch(e){registered.delete(ctx);throw e;}
}
/** Connect to a dedicated vocal tap or master bus; does not change audible routing. */
export async function recordPcm(ctx:AudioContext, source:AudioNode, options:{channels?:1|2|3;maxSeconds?:number;processedSource?:AudioNode}={}):Promise<Capture>{
  const count=options.channels??1, maxSeconds=options.maxSeconds??180;
  if(source.context!==ctx || ![1,2,3].includes(count) || (count===3?options.processedSource?.context!==ctx:options.processedSource!==undefined) || !Number.isFinite(maxSeconds) || maxSeconds<=0 || maxSeconds>300)throw new Error('Configuración de grabación inválida');
  if(!ctx.audioWorklet)throw new Error('AudioWorklet requiere un navegador compatible y HTTPS o localhost');
  await ensureWorklet(ctx);
  if(ctx.state!=='running')throw new Error('Activa AudioContext desde una acción del usuario antes de grabar');
  const maxFrames=Math.floor(ctx.sampleRate*maxSeconds);
  if(maxFrames<1 || maxFrames*count*4>128*1024*1024)throw new Error('Grabación supera el límite de memoria');
  const paired=count===3;
  const node=new AudioWorkletNode(ctx,'zk-pcm-capture-v1',{numberOfInputs:paired?2:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:paired?2:count,channelCountMode:'explicit',processorOptions:{channels:count,maxFrames,paired}});
  const mute=ctx.createGain(); mute.gain.value=0;
  const chunks:Float32Array[][]=Array.from({length:count},()=>[]);let frames=0, ended=false, stopping=false, timer:ReturnType<typeof setTimeout>|undefined, stopReason:string|undefined;
  let resolve!:(take:CapturedPcm)=>void, reject!:(reason:Error)=>void;
  const result=new Promise<CapturedPcm>((r,j)=>{resolve=r;reject=j;});
  // Prevent an unhandled rejection if caller attaches a handler after a device failure.
  void result.catch(()=>{});
  function cleanup(){if(timer!==undefined)clearTimeout(timer);for(const disconnect of [()=>source.disconnect(node),()=>options.processedSource?.disconnect(node),()=>node.disconnect(),()=>mute.disconnect()])try{disconnect();}catch{};node.port.onmessage=null;node.port.onmessageerror=null;node.onprocessorerror=null;try{node.port.close();}catch{}ctx.removeEventListener('statechange',stateChanged);}
  function fail(reason:Error){if(ended)return;ended=true;cleanup();for(const c of chunks)c.length=0;reject(reason);}
  function finish(interrupted?:string){
    if(ended)return;
    if(!frames){fail(new Error(interrupted??'La toma está vacía'));return;}
    try{
      const channels=chunks.map(parts=>{const out=new Float32Array(frames);let offset=0;for(const p of parts){out.set(p,offset);offset+=p.length;}parts.length=0;return out;});
      cleanup();ended=true;resolve({sampleRate:ctx.sampleRate,channels,interrupted});
    }catch(error){fail(error instanceof Error?error:new Error(String(error)));}
  }
  function stateChanged(){if(ctx.state==='closed')finish('AudioContext cerrado: se conservaron los bloques recibidos.');}
  node.port.onmessage=e=>{
    if(ended)return;
    try{
      const d=e.data;
      if(d.type==='chunk'){
        const arrays=d.channels as Float32Array[];const n=arrays?.[0]?.length??0;
        if(arrays?.length!==count || n<1 || frames+n>maxFrames || !arrays.every(a=>a instanceof Float32Array&&a.length===n))throw new Error('Bloque PCM inválido');
        for(let c=0;c<count;c++)chunks[c].push(arrays[c]);frames+=n;
      }else if(d.type==='done'){
        if(d.frames!==frames){finish('Grabación incompleta: se conservaron los bloques recibidos.');return;}
        finish(stopReason);
      }
    }catch(e){finish(e instanceof Error?e.message:String(e));}
  };
  node.onprocessorerror=()=>finish('Falló el procesador PCM; toma parcial.');
  node.port.onmessageerror=()=>finish('Falló la comunicación PCM; toma parcial.');
  ctx.addEventListener('statechange',stateChanged);
  try{source.connect(node,0,0);if(paired)options.processedSource!.connect(node,0,1);node.connect(mute);mute.connect(ctx.destination);}catch(e){fail(e instanceof Error?e:new Error(String(e)));throw e;}
  return {result,stop(reason){if(reason)stopReason=reason;if(!ended&&!stopping){stopping=true;try{node.port.postMessage('stop');timer=setTimeout(()=>finish('El procesador no confirmó el cierre; toma parcial.'),3000);}catch(e){finish('No se pudo cerrar el procesador; se conservaron los bloques recibidos.');}}return result;},abort(){fail(new Error('Grabación cancelada'));}};
}
