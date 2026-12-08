import {COMPOSITION_NAMES} from "./audio/zk-next/voiceProducer";
import {HIT_DETAILS} from "./audio/zk-next/hitLab";
import {recommendSignature,emptySignature,type Signature} from "./audio/zk-next/signature";
export function SignaturePanel({profile,disabled,onChange}:{profile:Signature;disabled:boolean;onChange:(p:Signature)=>void}){
 const r=recommendSignature(profile),count=Object.values(profile.composition).reduce((a,b)=>a+b,0)+Object.values(profile.mix).reduce((a,b)=>a+b,0);
 return <section className="creative-assist" aria-label="ZK Signature"><p className="eyebrow">ZK / SIGNATURE · 個性</p><h3>Tu identidad artística</h3><label className="toggle-row"><input type="checkbox" aria-label="Aprender mis preferencias musicales" checked={profile.enabled} disabled={disabled} onChange={e=>onChange({...profile,enabled:e.target.checked})}/>Aprender de mis elecciones</label>
 <p>Registra únicamente las versiones que decides guardar en Composition Lab y Hit Lab. Las preferencias permanecen en este dispositivo.</p>
 <div className="master-review-grid"><div><small>Elecciones guardadas</small><strong>{count}</strong></div><div><small>Composición sugerida</small><strong>{r.composition?COMPOSITION_NAMES[r.composition]:"Sin preferencia"}</strong></div><div><small>Master sugerido</small><strong>{r.mix?HIT_DETAILS[r.mix].name:"Sin preferencia"}</strong></div></div>
 <small>Requiere al menos dos elecciones de una misma opción y una ventaja sobre las demás. No escucha ni analiza tus conversaciones. No aprende de grabaciones automáticamente.</small>
 <button className="ghost-button" disabled={disabled||!count} onClick={()=>{if(window.confirm("¿Borrar las preferencias aprendidas? Tus proyectos se conservarán."))onChange({...emptySignature(),enabled:profile.enabled});}}>Reiniciar preferencias musicales</button></section>;
}
