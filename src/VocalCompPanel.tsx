import {useState,useRef} from "react";
import type {RecordedTake} from "./TakeLibrary";
import {composeVocalTakes,compareVocalTakes,alignVocalTakes} from "./audio/zk-next/vocalCompClient";
import type {AlignmentReport} from "./audio/zk-next/vocalAlignment";
import type {CompComparison} from "./audio/zk-next/compComparison";
import type {CaptureExport} from "./audio/zk-next/captureExport";
type Row={id:number;takeId:string;start:string;end:string};
export function VocalCompPanel({takes,disabled,onSave}:{takes:RecordedTake[];disabled:boolean;onSave:(result:CaptureExport)=>Promise<void>}){
 const eligible=takes.filter(t=>t.duration>=.08&&t.duration<=180&&t.blob.type==="audio/wav");
 const [rows,setRows]=useState<Row[]>([]),[fade,setFade]=useState(12),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 const [comparison,setComparison]=useState<CompComparison|null>(null);
 const [alignment,setAlignment]=useState<AlignmentReport|null>(null);
 const nextId=useRef(0),lock=useRef(false);
 const makeRow=(t:RecordedTake):Row=>({id:++nextId.current,takeId:t.id,start:"0",end:String(Math.floor(t.duration*1000)/1000)});
 function init(){if(eligible.length>=2)setRows([makeRow(eligible[0]),makeRow(eligible[1])]);}
 function update(id:number,patch:Partial<Row>){setComparison(null);setAlignment(null);setRows(old=>old.map(r=>r.id===id?{...r,...patch}:r));}
 function move(i:number,d:number){setComparison(null);setAlignment(null);setRows(old=>{const n=[...old];[n[i],n[i+d]]=[n[i+d],n[i]];return n;});}
 async function compare(){
  if(disabled||lock.current||rows.length<2)return;
  lock.current=true;setBusy(true);setError("");setComparison(null);
  try{
   const [a,b]=rows,first=eligible.find(t=>t.id===a.takeId),second=eligible.find(t=>t.id===b.takeId);
   if(!first||!second||first.id===second.id)throw Error("Selecciona dos tomas distintas.");
   if([a,b].some(r=>!r.start.trim()||!r.end.trim()))throw Error("Completa los tiempos.");
   setComparison(await compareVocalTakes([first.blob,second.blob],[{start:Number(a.start),end:Number(a.end)},{start:Number(b.start),end:Number(b.end)}]));
  }catch(e){setError(e instanceof Error?e.message:"No se pudo comparar.");}
  finally{lock.current=false;setBusy(false);}
 }
 async function align(){
  if(disabled||lock.current||rows.length<2)return;
  lock.current=true;setBusy(true);setError("");setAlignment(null);
  try{
   const [a,b]=rows,first=eligible.find(t=>t.id===a.takeId),second=eligible.find(t=>t.id===b.takeId);
   if(!first||!second||first.id===second.id)throw Error("Selecciona dos tomas distintas.");
   if([a,b].some(r=>!r.start.trim()||!r.end.trim()))throw Error("Completa los tiempos.");
   setAlignment(await alignVocalTakes([first.blob,second.blob],[{start:Number(a.start),end:Number(a.end)},{start:Number(b.start),end:Number(b.end)}]));
  }catch(e){setError(e instanceof Error?e.message:"No se pudo estimar el desfase.");}
  finally{lock.current=false;setBusy(false);}
 }
 function applyAlignment(){
  if(disabled||lock.current||alignment?.status!=="suggested"||alignment.offsetMs===null)return;
  const r=rows[1],source=eligible.find(t=>t.id===r?.takeId),shift=alignment.offsetMs/1000;
  const start=Number(r?.start)+shift,end=Number(r?.end)+shift;
  if(!source||start<0||end>source.duration||!Number.isFinite(start)||!Number.isFinite(end)){setError("El ajuste sale de la toma. Amplía o mueve el intervalo manualmente.");return;}
  update(r.id,{start:start.toFixed(4),end:end.toFixed(4)});setError("");setMessage("Intervalo 2 desplazado. Escucha el resultado; el audio original no cambió.");
 }
 async function save(){
  if(disabled||lock.current)return;
  lock.current=true;setBusy(true);setError("");setMessage("");
  try{
   const ids=[...new Set(rows.map(r=>r.takeId))],sources=ids.map(id=>eligible.find(t=>t.id===id));
   if(sources.some(t=>!t))throw Error("Una toma ya no está disponible.");
   if(rows.some(r=>!r.start.trim()||!r.end.trim()))throw Error("Completa los tiempos.");
   const result=await composeVocalTakes(sources.map(t=>t!.blob),rows.map(r=>({source:ids.indexOf(r.takeId),start:Number(r.start),end:Number(r.end)})),fade);
   await onSave(result);setMessage("Toma compuesta creada. Escúchala en la biblioteca y revisa las uniones.");
  }catch(e){setError(e instanceof Error?e.message:"No se pudo componer la toma.");}
  finally{lock.current=false;setBusy(false);}
 }
 if(eligible.length<2&&!rows.length)return null;
 const locked=disabled||busy;
 return <details className="creative-assist" aria-label="Vocal Comping PRO"><summary>Vocal Comping PRO · unir interpretaciones</summary>
 <p className="quality-note">Usa WAV mono de igual frecuencia de muestreo, preferentemente tomas directas. Selecciona intervalos en orden; no se alinean al beat. Los fundidos acortan ligeramente el resultado. Se conserva cada original.</p>
 {!rows.length?<button className="ghost-button" disabled={locked||eligible.length<2} onClick={init}>Preparar dos fragmentos</button>:<>
 {rows.map((r,i)=><div key={r.id} className="creative-assist"><strong>Fragmento {i+1}</strong><div className="controls-grid">
 <label className="control"><span>Toma</span><select aria-label={"Toma fragmento "+(i+1)} value={r.takeId} disabled={locked} onChange={e=>{const t=eligible.find(t=>t.id===e.target.value);if(t)update(r.id,{takeId:t.id,start:"0",end:String(Math.floor(t.duration*1000)/1000)});}}>{!eligible.some(t=>t.id===r.takeId)&&<option value={r.takeId}>Toma no disponible</option>}{eligible.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}</select></label>
 <label className="control"><span>Inicio (s)</span><input aria-label={"Inicio fragmento "+(i+1)} type="number" min="0" step=".01" value={r.start} disabled={locked} onChange={e=>update(r.id,{start:e.target.value})}/></label>
 <label className="control"><span>Final (s)</span><input aria-label={"Final fragmento "+(i+1)} type="number" min=".08" step=".01" value={r.end} disabled={locked} onChange={e=>update(r.id,{end:e.target.value})}/></label>
 </div><div className="editor-actions"><button className="ghost-button" disabled={locked||i===0} onClick={()=>move(i,-1)}>Subir</button><button className="ghost-button" disabled={locked||i===rows.length-1} onClick={()=>move(i,1)}>Bajar</button><button className="ghost-button" disabled={locked||rows.length<=2} onClick={()=>{setComparison(null);setAlignment(null);setRows(old=>old.filter(x=>x.id!==r.id));}}>Quitar fragmento</button></div></div>)}
 <section className="creative-assist" aria-label="Comparación técnica de interpretaciones"><strong>Comparar fragmentos 1 y 2</strong><p className="quality-note">Selecciona dos interpretaciones de la misma frase, de duración similar. Se comparan niveles y muestras cercanas a saturación, no afinación ni contenido. No modifica los fragmentos.</p><button className="ghost-button" disabled={locked||rows.length<2||rows[0].takeId===rows[1].takeId} onClick={()=>void compare()}>Comparar interpretaciones</button>
 {comparison&&<div role="status"><strong>{comparison.preferred===null?"Sin preferencia técnica":"Sugerencia técnica: fragmento "+(comparison.preferred+1)}</strong><p>{comparison.reason}</p>{comparison.quality.map((q,i)=><p key={i} className="quality-note">Fragmento {i+1}: pico {q.peakDb.toFixed(1)} dBFS · RMS activo {q.activeRmsDb===null?"No medible":q.activeRmsDb.toFixed(1)+" dBFS"} · {q.nearClipSamples} muestras cerca del límite.</p>)}</div>}</section>
 <section className="creative-assist" aria-label="Alineación vocal"><strong>Vocal Alignment · fragmentos 1 y 2</strong><p className="quality-note">Estima el desplazamiento global entre dos frases equivalentes (hasta ±150 ms). No estira el audio ni sincroniza sílabas individuales.</p><button className="ghost-button" disabled={locked||rows.length<2||rows[0].takeId===rows[1].takeId} onClick={()=>void align()}>Estimar desfase vocal</button>{alignment&&<div role="status"><strong>{alignment.offsetMs===null?"Sin ajuste fiable":(alignment.offsetMs>0?"+":"")+alignment.offsetMs.toFixed(0)+" ms"}</strong><p>{alignment.reason}</p>{alignment.correlation!==null&&<small>Coincidencia del contorno: {alignment.correlation.toFixed(2)} (no es una probabilidad).</small>}{alignment.status==="suggested"&&<button className="ghost-button" disabled={locked} onClick={applyAlignment}>Ajustar intervalo del fragmento 2</button>}</div>}</section>
 <label className="control"><span>Fundido entre fragmentos · {fade} ms</span><input type="range" aria-label="Fundido de comping" min={2} max={40} value={fade} disabled={locked} onChange={e=>setFade(Number(e.target.value))}/></label>
 <div className="editor-actions"><button className="ghost-button" disabled={locked||rows.length>=8||!eligible.length} onClick={()=>setRows(old=>[...old,makeRow(eligible[0])])}>Añadir fragmento</button><button className="primary-button" disabled={locked||eligible.length<2} onClick={()=>void save()}>{busy?"Componiendo…":"Crear nueva toma WAV"}</button></div></>}
 {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}</details>;
}
