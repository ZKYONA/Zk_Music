import {useState,useRef} from "react";
import type {RecordedTake} from "./TakeLibrary";
import {composeVocalTakes} from "./audio/zk-next/vocalCompClient";
import type {CaptureExport} from "./audio/zk-next/captureExport";
type Row={id:number;takeId:string;start:string;end:string};
export function VocalCompPanel({takes,disabled,onSave}:{takes:RecordedTake[];disabled:boolean;onSave:(result:CaptureExport)=>Promise<void>}){
 const eligible=takes.filter(t=>t.duration>=.08&&t.duration<=180&&t.blob.type==="audio/wav");
 const [rows,setRows]=useState<Row[]>([]),[fade,setFade]=useState(12),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 const nextId=useRef(0),lock=useRef(false);
 const makeRow=(t:RecordedTake):Row=>({id:++nextId.current,takeId:t.id,start:"0",end:String(Math.floor(t.duration*1000)/1000)});
 function init(){if(eligible.length>=2)setRows([makeRow(eligible[0]),makeRow(eligible[1])]);}
 function update(id:number,patch:Partial<Row>){setRows(old=>old.map(r=>r.id===id?{...r,...patch}:r));}
 function move(i:number,d:number){setRows(old=>{const n=[...old];[n[i],n[i+d]]=[n[i+d],n[i]];return n;});}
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
 </div><div className="editor-actions"><button className="ghost-button" disabled={locked||i===0} onClick={()=>move(i,-1)}>Subir</button><button className="ghost-button" disabled={locked||i===rows.length-1} onClick={()=>move(i,1)}>Bajar</button><button className="ghost-button" disabled={locked||rows.length<=2} onClick={()=>setRows(old=>old.filter(x=>x.id!==r.id))}>Quitar fragmento</button></div></div>)}
 <label className="control"><span>Fundido entre fragmentos · {fade} ms</span><input type="range" aria-label="Fundido de comping" min={2} max={40} value={fade} disabled={locked} onChange={e=>setFade(Number(e.target.value))}/></label>
 <div className="editor-actions"><button className="ghost-button" disabled={locked||rows.length>=8||!eligible.length} onClick={()=>setRows(old=>[...old,makeRow(eligible[0])])}>Añadir fragmento</button><button className="primary-button" disabled={locked||eligible.length<2} onClick={()=>void save()}>{busy?"Componiendo…":"Crear nueva toma WAV"}</button></div></>}
 {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}</details>;
}
