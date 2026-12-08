import {useEffect,useRef,useState} from "react";
import {matchedAuditionVolume} from "./audio/zk-next/hitLab";
import type {EqMatchCandidate,EqMatchTrial} from "./audio/zk-next/eqMatch";
import {measureReference} from "./audio/zk-next/referenceClient";
import {REFERENCE_BANDS,referenceNotes,type ReferenceMetrics} from "./audio/zk-next/referenceMatch";
const format=(n:number|null,unit:string)=>n===null?"No medible":n.toFixed(1)+" "+unit;
export function ReferenceMatch({mix,disabled,canTryEq,onTryEq,onSaveEq}:{mix:Blob;disabled:boolean;canTryEq:boolean;onTryEq:(source:Blob,a:ReferenceMetrics,b:ReferenceMetrics,start:number)=>Promise<EqMatchTrial>;onSaveEq:(candidate:EqMatchCandidate)=>Promise<void>}){
 const [file,setFile]=useState<File|null>(null),[mixStart,setMixStart]=useState("0"),[refStart,setRefStart]=useState("0"),[busy,setBusy]=useState(false),[error,setError]=useState(""),[report,setReport]=useState<{mix:Blob;reference:File;a:ReferenceMetrics;b:ReferenceMetrics;ms:string;rs:string}|null>(null);
 const [trial,setTrial]=useState<{report:typeof report;value:EqMatchTrial}|null>(null),[candidateUrl,setCandidateUrl]=useState(""),[originalUrl,setOriginalUrl]=useState("");
 const [listening,setListening]=useState<"original"|"candidate">("candidate");const audio=useRef<HTMLAudioElement>(null);
 const lock=useRef(false);
 const result=report?.mix===mix&&report.reference===file&&report.ms===mixStart&&report.rs===refStart?report:null;
 const currentTrial=trial&&result&&trial.report===result?trial.value:null,candidate=currentTrial?.candidate??null;
 useEffect(()=>{setCandidateUrl("");setOriginalUrl("");if(!candidate)return;const a=URL.createObjectURL(candidate.source),b=URL.createObjectURL(candidate.render.blob);setOriginalUrl(a);setCandidateUrl(b);return()=>{URL.revokeObjectURL(a);URL.revokeObjectURL(b);};},[candidate]);
 const originalLevel=candidate?.originalLufs??null,candidateLevel=candidate?.render.master?.outputLufs??null;
 const target=originalLevel!==null&&candidateLevel!==null?Math.min(originalLevel,candidateLevel):null;
 const volume=matchedAuditionVolume(listening==="original"?originalLevel:candidateLevel,target);
 useEffect(()=>{if(audio.current){audio.current.volume=volume;if(disabled||busy)audio.current.pause();}},[candidateUrl,originalUrl,listening,disabled,busy,volume]);
 async function tryEq(){if(!result||lock.current||disabled||!canTryEq)return;lock.current=true;setBusy(true);setError("");setTrial(null);try{const value=await onTryEq(mix,result.a,result.b,Number(mixStart));setListening("candidate");setTrial({report:result,value});}catch(e){setError(e instanceof Error?e.message:"No se pudo probar EQ.");}finally{lock.current=false;setBusy(false);}}
 async function saveEq(){if(!candidate||lock.current||disabled||!canTryEq)return;audio.current?.pause();lock.current=true;setBusy(true);try{await onSaveEq(candidate);setTrial(null);}catch(e){setError(e instanceof Error?e.message:"No se pudo guardar.");}finally{lock.current=false;setBusy(false);}}
 async function compare(){if(!file||lock.current||disabled)return;lock.current=true;setBusy(true);setError("");setReport(null);
 try{const a=await measureReference(mix,Number(mixStart)),b=await measureReference(file,Number(refStart),true);setReport({mix,reference:file,a,b,ms:mixStart,rs:refStart});}catch(e){setError(e instanceof Error?e.message:"No se pudo comparar.");}finally{lock.current=false;setBusy(false);}}
 return <section className="creative-assist reference-match" aria-label="ZK Reference Match"><p className="eyebrow">ZK / REFERENCE MATCH · 音響</p><h3>Compara tu mezcla con una referencia</h3><p>Importa un audio propio o autorizado y compara hasta 30 segundos de cada canción. El archivo no se sube ni se incorpora a tu proyecto.</p>
 <label>Audio de referencia<input type="file" aria-label="Audio de referencia" accept="audio/*,.wav,.mp3,.flac,.m4a,.ogg" disabled={busy||disabled} onChange={e=>{setFile(e.target.files?.[0]??null);setReport(null);setError("");}}/></label>
 <div className="producer-fields"><label>Inicio de tu mezcla (s)<input type="number" min="0" max="299" step="1" value={mixStart} disabled={busy||disabled} onChange={e=>setMixStart(e.target.value)}/></label><label>Inicio de la referencia (s)<input type="number" min="0" max="299" step="1" value={refStart} disabled={busy||disabled} onChange={e=>setRefStart(e.target.value)}/></label></div>
 <button className="primary-button" disabled={!file||busy||disabled||mixStart===""||refStart===""} onClick={()=>void compare()}>{busy?"Analizando audio…":"Comparar referencia"}</button>
 {error&&<p role="alert">{error}</p>}
 {result&&<><p role="status">Comparación lista · mezcla {result.a.duration.toFixed(1)} s / referencia {result.b.duration.toFixed(1)} s.</p>
 <table className="reference-table"><thead><tr><th>Medición</th><th>Tu mezcla</th><th>Referencia</th></tr></thead><tbody>{([{n:"Sonoridad estimada",a:result.a.lufs,b:result.b.lufs,u:"LUFS"},{n:"Pico de muestra",a:result.a.peakDb,b:result.b.peakDb,u:"dBFS"},{n:"Factor de cresta",a:result.a.crestDb,b:result.b.crestDb,u:"dB"},{n:"Energía lateral",a:result.a.sidePercent,b:result.b.sidePercent,u:"%"},{n:"Correlación estéreo",a:result.a.correlation,b:result.b.correlation,u:""}]).map(x=><tr key={x.n}><th>{x.n}</th><td>{format(x.a,x.u)}</td><td>{format(x.b,x.u)}</td></tr>)}</tbody></table>
 <h4>Energía relativa por frecuencia</h4>{result.a.bands&&result.b.bands?<><small>Rosa: mezcla · azul: referencia</small>{REFERENCE_BANDS.map((b,i)=><div className="reference-band" key={b.name}><span>{b.name} · {b.min}–{b.max} Hz</span>{[result.a.bands![i],result.b.bands![i]].map((n,j)=><div className="reference-bar-row" key={j}><div className="reference-bar"><div style={{width:n+"%",background:j?"#75bdd8":"#e58bbf"}}/></div><span>{n.toFixed(1)}%</span></div>)}</div>)}</>:<p>No se pudo medir energía espectral.</p>}
 <h4>Qué revisar</h4><ul>{referenceNotes(result.a,result.b).map(x=><li key={x}>{x}</li>)}</ul>
 <div className="creative-assist" aria-label="ZK Auto EQ Match" role="region"><h4>Auto EQ Match</h4><p>Prueba una ecualización instrumental de hasta ±1,5 dB por banda. Las voces y ecualizaciones personalizadas quedan intactas.</p>
 <button className="primary-button" disabled={disabled||busy||!canTryEq} onClick={()=>void tryEq()}>Probar corrección EQ</button>
 {!canTryEq&&<small>Requiere proyecto guardado, master activo y duración máxima de 120 s.</small>}
 {currentTrial&&<p role="status">{currentTrial.message}</p>}
 {candidate&&<><div className="master-review-grid"><div><small>Distancia espectral inicial</small><strong>{candidate.before.toFixed(1)} pp</strong></div><div><small>Distancia con EQ</small><strong>{candidate.after.toFixed(1)} pp</strong></div><div><small>Graves / medios / agudos</small><strong>{[candidate.eq.low,candidate.eq.mid,candidate.eq.high].map(x=>x.toFixed(1)).join(" / ")} dB</strong></div></div><small>Pistas: {candidate.changed.join(", ")}</small>
 <div className="editor-actions"><button disabled={busy||disabled} className="ghost-button" aria-pressed={listening==="original"} onClick={()=>{audio.current?.pause();setListening("original");}}>Original</button><button disabled={busy||disabled} className="ghost-button" aria-pressed={listening==="candidate"} onClick={()=>{audio.current?.pause();setListening("candidate");}}>Con EQ</button></div>
 {(listening==="original"?originalUrl:candidateUrl)&&<audio ref={audio} controls aria-label="Escuchar comparación EQ" src={listening==="original"?originalUrl:candidateUrl} preload="metadata" onLoadedMetadata={()=>{if(audio.current)audio.current.volume=volume;}}/>}
 <small>Preescucha igualada por sonoridad integrada de la canción completa. No cambia el WAV.</small>
 <button className="primary-button" disabled={busy||disabled||!canTryEq} onClick={()=>void saveEq()}>Guardar EQ como copia</button><button className="ghost-button" disabled={busy||disabled} onClick={()=>{audio.current?.pause();setTrial(null);}}>Descartar corrección</button></>}
 <small>La distancia mide diferencias de energía relativa, no calidad artística. El ajuste se prueba en toda la canción, pero la similitud se mide en el fragmento seleccionado.</small></div></>}
 <small>Mediciones aproximadas de fragmentos, no de la canción completa. El análisis por sí solo no aplica EQ ni copia contenido musical. Compara secciones equivalentes.</small></section>;
}
