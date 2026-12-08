import {useEffect,useRef,useState} from "react";
import type {EditedAudio} from "./audio/zk-next/editClient";
import {neuralClean} from "./audio/zk-next/neuralVoiceClient";
export function NeuralVoicePanel({blob,duration,disabled,onBusy,onSave}:{blob:Blob;duration:number;disabled:boolean;onBusy:(b:boolean)=>void;onSave:(r:EditedAudio)=>Promise<void>}){
 const [preview,setPreview]=useState<EditedAudio|null>(null),[url,setUrl]=useState(""),[original,setOriginal]=useState(""),[which,setWhich]=useState<"original"|"clean">("clean"),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[engine,setEngine]=useState<"embedded"|"external">("embedded");
 const lock=useRef(false),audio=useRef<HTMLAudioElement>(null);
 useEffect(()=>{setPreview(null);setMessage("");const u=URL.createObjectURL(blob);setOriginal(u);return()=>URL.revokeObjectURL(u);},[blob]);
 useEffect(()=>{setUrl("");if(!preview)return;const u=URL.createObjectURL(preview.blob);setUrl(u);return()=>URL.revokeObjectURL(u);},[preview]);
 async function run(save=false){if(lock.current||disabled||duration<.25||duration>30)return;lock.current=true;setBusy(true);onBusy(true);audio.current?.pause();setMessage("");
 try{if(save&&preview){await onSave(preview);setMessage("Copia neuronal guardada.");}else{setPreview(null);const result=await neuralClean(blob,engine);setPreview(result);setWhich("clean");setMessage("Preescucha neuronal lista. Comprueba consonantes y respiraciones.");}}catch(e){setMessage(e instanceof Error?e.message:"No se pudo limpiar la toma.");}finally{lock.current=false;setBusy(false);onBusy(false);}}
 return <section className="creative-assist" aria-label="ZK Neural Voice"><p className="eyebrow">ZK / NEURAL VOICE · 音声</p><h3>Limpieza neuronal local (experimental)</h3><p>Procesa la toma original con RNNoise integrado al 55% de mezcla. No necesita FFmpeg, Internet ni una API de pago. El modo externo es opcional y requiere configuración.</p><small>Voz mono aislada de hasta 30 segundos. Esta preescucha es independiente de los otros ajustes de edición. Conserva la toma original.</small>
 <label className="control">Motor neuronal<select aria-label="Motor neuronal" value={engine} disabled={disabled||busy} onChange={e=>{setEngine(e.target.value as typeof engine);setPreview(null);setMessage("");}}><option value="embedded">RNNoise integrado (WASM)</option><option value="external">FFmpeg externo (opcional)</option></select></label>
 <button className="primary-button" disabled={disabled||busy||duration<.25||duration>30} onClick={()=>void run()}>{busy?"Procesando…":"Probar limpieza neuronal"}</button>
 {message&&<p role="status">{message}</p>}
 {preview&&url&&<><div className="editor-actions"><button className="ghost-button" aria-pressed={which==="original"} disabled={disabled||busy} onClick={()=>{audio.current?.pause();setWhich("original");}}>Original</button><button className="ghost-button" aria-pressed={which==="clean"} disabled={disabled||busy} onClick={()=>{audio.current?.pause();setWhich("clean");}}>Limpieza neuronal</button></div><audio ref={audio} controls aria-label="Preescucha neuronal" src={which==="original"?original:url} preload="metadata"/><button className="primary-button" disabled={disabled||busy} onClick={()=>void run(true)}>Guardar copia neuronal</button></>}
 </section>;
}
