import {useState} from "react";
import type {StudioTrack} from "./audio/zk-next/mixClient";
import type {MixRole} from "./audio/zk-next/smartMix";
import {planMixCommand,type MixCommandPlan} from "./audio/zk-next/mixCommands";
export function MixCommandPanel({tracks,roles,disabled,onApply}:{tracks:StudioTrack[];roles:Record<string,MixRole>;disabled:boolean;onApply:(plan:MixCommandPlan)=>void}){
 const [input,setInput]=useState(""),[review,setReview]=useState(false),[message,setMessage]=useState("");
 let plan:MixCommandPlan|null=null,error="";
 if(review){try{plan=planMixCommand(input,tracks,roles);}catch(e){error=e instanceof Error?e.message:"No se pudo interpretar."}}
 function apply(){if(disabled||!plan)return;onApply(plan);setReview(false);setMessage("Ajuste aplicado. Puedes deshacerlo en un paso y volver a preescuchar la mezcla.");}
 return <section className="creative-assist" aria-label="Asistente de mezcla por instrucciones"><p className="eyebrow">ZK / MIX COMMANDS</p><h3>Modifica tu mezcla con palabras</h3><small>Comandos locales de una acción. Revisa el cambio antes de aplicarlo; no se usa un modelo generativo ni se altera el archivo original.</small>
 <div className="editor-actions">{["Sube la voz 2 dB","Baja la instrumental 2 dB","Más reverb en la voz","Voz más clara","Bajo más potente"].map(s=><button key={s} className="ghost-button" disabled={disabled} onClick={()=>{setInput(s);setReview(true);setMessage("");}}>{s}</button>)}</div>
 <label className="control"><span><strong>Instrucción musical</strong></span><input aria-label="Instrucción de mezcla" value={input} maxLength={160} disabled={disabled} onChange={e=>{setInput(e.target.value);setReview(false);setMessage("");}} placeholder="Sube la voz 2 dB"/></label>
 <button className="ghost-button" disabled={disabled||!input.trim()} onClick={()=>{setReview(true);setMessage("");}}>Revisar cambio musical</button>
 {error&&<p role="alert">{error}</p>}{plan&&<div className="quality-note" aria-label="Cambios propuestos"><strong>{plan.label}</strong><ul>{plan.patches.map(p=><li key={p.id}>{p.name}: {p.detail}</li>)}</ul><button className="primary-button" disabled={disabled} onClick={apply}>Aplicar cambio musical</button></div>}{message&&<p role="status">{message}</p>}</section>;
}
