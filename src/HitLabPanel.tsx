import {useEffect,useRef,useState} from "react";
import {HIT_DETAILS,HIT_MAX_SECONDS,matchedAuditionVolume,reviewHitVersions,type HitVersion,type HitProfile} from "./audio/zk-next/hitLab";
import {reviewMaster} from "./audio/zk-next/mastering";
interface Props{versions:HitVersion[];busy:boolean;canRun:boolean;canSave:boolean;status:string;duration:number;onRun:()=>void;onChoose:(profile:HitProfile)=>void;onDiscard:()=>void}
export function HitLabPanel({versions,busy,canRun,canSave,status,duration,onRun,onChoose,onDiscard}:Props){
 const [selected,setSelected]=useState<HitProfile>("balanced"),[matched,setMatched]=useState(true),[url,setUrl]=useState("");
 const audio=useRef<HTMLAudioElement>(null);
 const review=reviewHitVersions(versions);
 const version=versions.find(v=>v.profile===selected)??versions[0];
 const levels=versions.flatMap(v=>v.result.master?.outputLufs==null?[]:[v.result.master.outputLufs]);
 const reference=levels.length?Math.min(...levels):null,volume=matched?matchedAuditionVolume(version?.result.master?.outputLufs??null,reference):1;
 useEffect(()=>{setUrl("");if(!version)return;const u=URL.createObjectURL(version.result.blob);setUrl(u);return()=>URL.revokeObjectURL(u);},[version]);
 useEffect(()=>{if(audio.current)audio.current.volume=volume;},[volume,url]);
 useEffect(()=>{if(busy)audio.current?.pause();},[busy]);
 return <section className="creative-assist hit-lab" aria-label="ZK Hit Lab"><header className="hit-heading"><div><p className="eyebrow">ZK / HIT LAB · 音楽研究所</p><h3>Compara tres versiones</h3><p>Escucha distintos balances y masters sobre el mismo arreglo. Elige una versión y conserva el proyecto original.</p></div><span className="chip">A / B / C</span></header>
 <div className="editor-actions"><button className="primary-button" disabled={busy||!canRun||duration>HIT_MAX_SECONDS} onClick={onRun}>Generar 3 versiones</button>{versions.length>0&&<button className="ghost-button" disabled={busy} onClick={onDiscard}>Descartar comparativas</button>}</div>
 {duration>HIT_MAX_SECONDS&&<small>Hit Lab admite hasta 180 segundos por canción para limitar memoria.</small>}
 {!canRun&&duration>0&&duration<=HIT_MAX_SECONDS&&<small>Guarda el proyecto y detén la reproducción antes de generar las comparativas.</small>}
 {status&&<p role="status" aria-label="Estado de generación Hit Lab">{status}</p>}
 {versions.length>0&&<><p role="status" aria-label="Revisión técnica de mezclas">{review.recommended?"Recomendación técnica: "+HIT_DETAILS[review.recommended].name+". ":"Sin preferencia automática. "}{review.reason}</p><div className="hit-cards">{versions.map((v,i)=>{const m=v.result.master,score=review.scores.find(s=>s.profile===v.profile),excluded=review.excluded.find(s=>s.profile===v.profile);return <button key={v.profile} className={"hit-card"+(version?.profile===v.profile?" selected":"")} aria-pressed={version?.profile===v.profile} aria-label={"Escuchar versión "+HIT_DETAILS[v.profile].name} disabled={busy} onClick={()=>{audio.current?.pause();setSelected(v.profile);}}><small>{["A","B","C"][i]} · {HIT_DETAILS[v.profile].name}</small><strong>{m?.outputLufs==null?"No medible":m.outputLufs.toFixed(1)+" LUFS"}</strong><span>{HIT_DETAILS[v.profile].description}</span><span>{m?m.estimatedPeakDbtp.toFixed(1)+" dBTP · "+m.limiterReductionDb.toFixed(1)+" dB limitador":"Sin master"}</span><span>{m&&reviewMaster(m).status==="ready"?"Objetivo técnico alcanzado":"Revisar resultado"}</span>{score&&<span>Δ objetivo {score.gap.toFixed(1)} LU · factor de cresta {score.crest.toFixed(1)} dB</span>}{excluded&&<span>{excluded.reason}</span>}{review.recommended===v.profile&&<strong>Recomendación técnica</strong>}</button>;})}</div>
 <label className="toggle-row"><input type="checkbox" aria-label="Igualar volumen de escucha" checked={matched} disabled={busy} onChange={e=>setMatched(e.target.checked)}/>Igualar volumen de escucha (solo preescucha)</label>
 {matched&&levels.length!==versions.length&&<small>Una o más versiones no tienen sonoridad medible; no se pueden igualar todas.</small>}
 {version&&url&&<div className="editor-preview"><audio ref={audio} src={url} controls aria-label="Reproductor comparativo Hit Lab" preload="metadata" onLoadedMetadata={()=>{if(audio.current)audio.current.volume=volume;}}/><small>{HIT_DETAILS[version.profile].name} · {matched?volume===1?"Sin atenuación":(20*Math.log10(volume)).toFixed(1)+" dB de atenuación":"Nivel original"} · el WAV conserva su nivel original.</small></div>}
 <button className="primary-button" disabled={busy||!canSave||!version} onClick={()=>{audio.current?.pause();if(version)onChoose(version.profile);}}>Guardar versión elegida como copia</button>{review.recommended&&<button className="ghost-button" disabled={busy||!canSave} onClick={()=>{audio.current?.pause();onChoose(review.recommended!);}}>Guardar recomendación de mezcla como copia</button>}</>}
 <small>No predice éxitos comerciales ni calidad artística. Las diferencias son ajustes de mezcla y master, no nuevas composiciones. Las pistas y el arreglo siguen siendo editables.</small></section>;
}
