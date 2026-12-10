import type {CompositionFailure} from "./audio/zk-next/compositionBatch";
import {reviewCompositions} from "./audio/zk-next/compositionReview";
import type {VocalHarmonyReport} from "./audio/zk-next/voiceProducer";
import {useEffect,useRef,useState} from "react";
import {COMPOSITION_NAMES,type CompositionStyle} from "./audio/zk-next/voiceProducer";
import {matchedAuditionVolume} from "./audio/zk-next/hitLab";
import type {MixProject} from "./storage/projectStore";
import type {RenderedMix} from "./audio/zk-next/mixClient";
export interface CompositionCandidate{style:CompositionStyle;project:MixProject;result:RenderedMix;report:string;harmonicReport?:VocalHarmonyReport}
const DESCRIPTIONS:Record<CompositionStyle,string>={classic:"Acompañamiento de referencia del género.",melodic:"Más movimiento de notas y progresión alternativa.",rhythmic:"Acentos sincopados y frases musicales cortas."};
export function CompositionLab({versions,failures=[],busy,onChoose,onDiscard}:{versions:CompositionCandidate[];failures?:CompositionFailure[];busy:boolean;onChoose:(style:CompositionStyle)=>void;onDiscard:()=>void}){
 const [style,setStyle]=useState<CompositionStyle>("classic"),[url,setUrl]=useState("");
 const audio=useRef<HTMLAudioElement>(null),v=versions.find(x=>x.style===style)??versions[0];
 const review=reviewCompositions(versions);
 const levels=versions.flatMap(x=>x.result.master?.outputLufs==null?[]:[x.result.master.outputLufs]);
 const volume=matchedAuditionVolume(v?.result.master?.outputLufs??null,levels.length?Math.min(...levels):null);
 useEffect(()=>{setUrl("");if(!v)return;const u=URL.createObjectURL(v.result.blob);setUrl(u);return()=>URL.revokeObjectURL(u);},[v]);
 useEffect(()=>{if(audio.current){audio.current.volume=volume;if(busy)audio.current.pause();}},[volume,url,busy]);
 if(!versions.length)return null;
 return <section className="creative-assist hit-lab" aria-label="ZK Composition Lab"><p className="eyebrow">ZK / COMPOSITION LAB · 作曲</p><h3>Elige tu composición</h3><p>Arreglos de la misma idea, con la misma voz, tempo y tonalidad. Ninguno reemplaza una sesión existente.</p>
 {failures.length>0&&<p role="alert">No se completaron: {failures.map(f=>COMPOSITION_NAMES[f.style]).join(", ")}. Las versiones disponibles se conservan para escuchar y guardar manualmente.</p>}
 <p role="status" aria-label="Revisión técnica de composiciones">{review.recommended?"Recomendación técnica: "+COMPOSITION_NAMES[review.recommended]+". ":"Sin preferencia automática. "}{review.reason}</p>
 <div className="hit-cards">{versions.map(x=><button key={x.style} className={"hit-card"+(x.style===v.style?" selected":"")} aria-pressed={x.style===v.style} aria-label={"Elegir composición "+COMPOSITION_NAMES[x.style]} disabled={busy} onClick={()=>{audio.current?.pause();setStyle(x.style);}}><small>{COMPOSITION_NAMES[x.style]}</small><strong>{x.project.tempo} BPM</strong><span>{DESCRIPTIONS[x.style]}</span><span>{x.result.master?.outputLufs==null?"LUFS no medibles":x.result.master.outputLufs.toFixed(1)+" LUFS"}</span><span>{x.project.tracks.length} pistas editables</span>{review.scores.find(s=>s.style===x.style)&&<span>Objetivo: Δ {review.scores.find(s=>s.style===x.style)!.gap.toFixed(1)} LU · limitación {review.scores.find(s=>s.style===x.style)!.limiting.toFixed(1)} dB</span>}{review.scores.find(s=>s.style===x.style)&&<span>Factor de cresta: {review.scores.find(s=>s.style===x.style)!.crest.toFixed(1)} dB</span>}{review.scores.find(s=>s.style===x.style)?.coverage!=null&&<span>Coincidencia armónica vocal: {review.scores.find(s=>s.style===x.style)!.coverage}%</span>}{review.excluded.find(s=>s.style===x.style)&&<span>No elegible automáticamente: {review.excluded.find(s=>s.style===x.style)!.reason}</span>}{review.recommended===x.style&&<strong>Recomendación técnica</strong>}</button>)}</div>
 {url&&<div className="editor-preview"><audio ref={audio} src={url} controls preload="metadata" aria-label="Escuchar composición elegida" onLoadedMetadata={()=>{if(audio.current)audio.current.volume=volume;}}/><small>Preescucha igualada cuando la sonoridad es medible. La exportación mantiene su nivel original.</small></div>}
 <div className="editor-actions"><button className="primary-button" disabled={busy} onClick={()=>{audio.current?.pause();onChoose(v.style);}}>Guardar composición elegida</button>{review.recommended&&<button className="ghost-button" disabled={busy} onClick={()=>{audio.current?.pause();onChoose(review.recommended!);}}>Guardar recomendación técnica</button>}<button className="ghost-button" disabled={busy} onClick={onDiscard}>Descartar composiciones</button></div><small>Son alternativas basadas en reglas musicales, no una predicción de éxito. Solo se guarda la elegida.</small></section>;
}
