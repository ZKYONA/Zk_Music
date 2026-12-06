import {useState} from "react";
import {analyzeTakePitch} from "./audio/zk-next/editClient";
import type {PitchRegion,PitchEdit} from "./audio/zk-next/vocalPitch";
const names=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"];
const name=(m:number)=>{const n=Math.round(m);return names[(n%12+12)%12]+(Math.floor(n/12)-1);};
export function VocalPitchEditor({blob,duration,disabled,edits,onChange,onBusy}:{blob:Blob;duration:number;disabled:boolean;edits:PitchEdit[];onChange:(edits:PitchEdit[])=>void;onBusy:(busy:boolean)=>void}){
 const [regions,setRegions]=useState<PitchRegion[]>([]),[selected,setSelected]=useState(0),[message,setMessage]=useState(""),[page,setPage]=useState(0);
 const range=regions[selected],amount=edits.find(e=>e.start===range?.start)?.semitones??0;
 const pages=Math.max(1,Math.ceil(duration/10)),start=page*10,span=Math.min(10,duration-start);
 const visible=regions.map((n,i)=>({n,i})).filter(({n})=>n.end>start&&n.start<start+span);
 const pitches=visible.map(({n})=>Math.round(n.midi));const lo=Math.max(30,Math.min(48,...pitches)-2),hi=Math.min(90,Math.max(72,...pitches)+2);
 const y=(m:number)=>12+(hi-m)/(hi-lo)*152;
 async function analyze(){onBusy(true);setMessage("Analizando voz…");try{const notes=await analyzeTakePitch(blob);setRegions(notes);setSelected(0);setPage(0);onChange([]);setMessage(notes.length?notes.length+" regiones detectadas. Selecciona una nota.":"No se detectaron notas vocales suficientemente claras.");}catch(e){setMessage(e instanceof Error?e.message:"Análisis fallido.");}finally{onBusy(false);}}
 function change(semitones:number){if(!range)return;const next=edits.filter(e=>e.start!==range.start);if(Math.abs(semitones)>.005)next.push({start:range.start,end:range.end,semitones,sourceMidi:range.midi});onChange(next.sort((a,b)=>a.start-b.start));}
 return <section className="creative-assist vocal-pitch" aria-label="Editor de afinación vocal"><p className="eyebrow">ZK PITCH / NOTE EDITOR</p><h3>Afinación vocal por nota</h3>
 <div className="editor-actions"><button className="ghost-button" disabled={disabled} onClick={()=>void analyze()}>Analizar notas vocales</button><button className="ghost-button" disabled={disabled||!regions.length} onClick={()=>onChange(regions.map(n=>({start:n.start,end:n.end,sourceMidi:n.midi,semitones:Math.round(n.midi)-n.midi})).filter(e=>Math.abs(e.semitones)>.005))}>Afinar notas al semitono</button><button className="ghost-button" disabled={disabled||!edits.length} onClick={()=>onChange([])}>Quitar correcciones</button></div>
 {message&&<p role="status">{message}</p>}
 {regions.length>0&&<><div className="editor-actions"><button className="ghost-button" disabled={disabled||page===0} onClick={()=>setPage(p=>p-1)}>Anterior</button><output>{start.toFixed(0)}–{(start+span).toFixed(1)} s</output><button className="ghost-button" disabled={disabled||page>=pages-1} onClick={()=>setPage(p=>p+1)}>Siguiente</button></div>
 <div className="pitch-note-graph"><svg viewBox="0 0 480 186" role="img" aria-label="Notas vocales detectadas">
 {Array.from({length:hi-lo+1},(_,i)=>lo+i).map(m=><g key={m}><line x1="35" x2="475" y1={y(m)} y2={y(m)} stroke="currentColor" opacity={m%12===0?.45:.12}/>{m%3===0&&<text x="2" y={y(m)+3} fill="currentColor" fontSize="9">{name(m)}</text>}</g>)}
 {visible.map(({n,i})=>{const shift=edits.find(e=>e.start===n.start)?.semitones??0,x=35+(Math.max(start,n.start)-start)/span*440,w=Math.max(2,(Math.min(start+span,n.end)-Math.max(start,n.start))/span*440);return <g key={i} onClick={()=>{if(!disabled)setSelected(i);}} style={{cursor:disabled?"default":"pointer"}}><rect x={x} y={y(n.midi)-3} width={w} height="6" fill="#816c99" opacity=".45"/><rect x={x} y={y(n.midi+shift)-4} width={w} height="8" rx="2" fill={i===selected?"#e6caff":"#9dd4be"}/></g>;})}
 </svg></div>
 <label className="control"><span><strong>Nota detectada</strong><output>{range?name(range.midi)+" · "+range.start.toFixed(2)+" s":""}</output></span><select aria-label="Nota vocal seleccionada" disabled={disabled} value={selected} onChange={e=>{const i=+e.target.value;setSelected(i);setPage(Math.floor(regions[i].start/10));}}>{regions.map((n,i)=><option key={i} value={i}>{name(n.midi)} · {n.start.toFixed(2)} s · {Math.round(n.confidence*100)}%</option>)}</select></label>
 <label className="control"><span><strong>Corrección de nota</strong><output>{(amount*100).toFixed(0)} cents · {range?name(range.midi+amount):""}</output></span><input aria-label="Corrección de nota vocal" type="range" min={-300} max={300} step={1} value={Math.round(amount*100)} disabled={disabled} onChange={e=>change(+e.target.value/100)}/></label></>}
 <small>Usa voz aislada monofónica. Detecta regiones estables y permite corregir hasta ±3 semitonos sin cambiar duración. Procesamiento granular experimental, no preserva formantes. Las zonas sin nota detectada permanecen intactas en esta etapa. Guarda una copia WAV para conservar el resultado.</small>
 </section>;
}
