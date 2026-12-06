import {audibleTracks,GROUP_NAMES,type GroupMixer} from "./audio/zk-next/groupMixer";
import {MAX_TRACKS} from "./audio/zk-next/studioLimits.ts";
import {timelineTicks,type GridMode} from "./audio/zk-next/timelineGrid";
import type {StudioTrack} from "./audio/zk-next/mixClient";
import {clipLength} from "./audio/zk-next/clips";
import {meterFraction,METER_FLOOR} from "./audio/zk-next/meters";
interface Props{groups:GroupMixer;tempo:number;grid:GridMode;tracks:StudioTrack[];meters:Record<string,number>;playhead:number;span:number;disabled:boolean;onChange:(id:string,patch:Partial<StudioTrack>)=>void;onInspect:(id:string)=>void}
const tone=(i:number)=>"track-tone-"+i%5;
export function MixerDesk({groups,tempo,grid,tracks,meters,playhead,span,disabled,onChange,onInspect}:Props){
 const audible=new Set(audibleTracks(tracks,groups).map(t=>t.id));
 return <section className="mixer-desk" aria-label="Mesa de mezcla rápida">
  <header className="desk-heading"><div><p className="eyebrow">SAKURA / MESA DE MEZCLA</p><h3>Arreglo y canales</h3></div><span className="chip">{tracks.length}/{MAX_TRACKS} pistas · 48 kHz</span></header>
  {!tracks.length?<p className="desk-empty">Importa audio, añade una toma o crea un beat para comenzar. Aquí aparecerán los clips y los canales reales de tu proyecto.</p>:<>
   <div className="desk-arrangement" aria-label="Vista general de la línea de tiempo">
    <div className="desk-ruler"><span>PISTA</span><div className={grid==="seconds"||grid==="free"?"":"musical-ruler"}>{grid==="seconds"||grid==="free"?Array.from({length:5},(_,i)=><small key={i}>{(span*i/4).toFixed(1)}s</small>):timelineTicks(span,tempo).map(t=><small style={{left:`${t.seconds/span*100}%`}} key={t.seconds}>C{t.label}</small>)}</div></div>
    {tracks.map((t,i)=><div className={`desk-lane ${tone(i)}`} key={t.id}>
     <button className="desk-lane-name" title={t.name} onClick={()=>onInspect(t.id)}><span>{i+1}</span><strong>{t.name}</strong></button>
     <div className={`desk-lane-timeline ${grid!=="seconds"&&grid!=="free"?"musical-grid":""}`} style={grid!=="seconds"&&grid!=="free"?{backgroundSize:`${240/tempo/span*100}% 100%`}:undefined}><button className="desk-clip" title={`${t.name} · ${clipLength(t).toFixed(2)} s`} aria-label={`Inspeccionar clip ${i+1}`} onClick={()=>onInspect(t.id)} style={{left:`${t.offset/span*100}%`,width:`${clipLength(t)/span*100}%`,opacity:audible.has(t.id)?1:.35}}>
      {t.peaks?.length?<span className="desk-wave" aria-hidden="true">{t.peaks.filter((_,j)=>{const sec=(j+.5)*t.duration/t.peaks!.length;return sec>=(t.trimStart??0)&&sec<=(t.trimEnd??t.duration);}).map((p,j)=><i key={j} style={{height:`${Math.max(3,p*100)}%`}}/>)}</span>:null}
      <small>{t.name}</small>
     </button><i className="desk-cursor" style={{left:`${Math.min(100,playhead/span*100)}%`}}/></div>
    </div>)}
   </div>
   <div className="desk-channel-bank" aria-label="Canales de mezcla">
    {tracks.map((t,i)=>{const db=meters[t.id]??METER_FLOOR;return <article className={`desk-channel ${tone(i)}`} key={t.id}>
     <button className="desk-channel-name" title={t.name} onClick={()=>onInspect(t.id)}><small>CH {String(i+1).padStart(2,"0")}{t.group?" · "+GROUP_NAMES[t.group]:""}</small><strong>{t.name}</strong></button>
     <div className="desk-fader-block"><div className="desk-scale" aria-hidden="true"><span>+12</span><span>0</span><span>−12</span><span>−24</span><span>−36</span></div>
      <input className="desk-fader" type="range" min={-36} max={12} step={.5} value={t.gainDb} disabled={disabled} aria-label={`Fader canal ${i+1}`} onChange={e=>onChange(t.id,{gainDb:+e.target.value})}/>
      <div className="desk-meter" aria-hidden="true"><i className={db>=0?"over":""} style={{height:`${meterFraction(db)*100}%`}}/></div>
     </div>
     <output className="desk-db">{t.gainDb.toFixed(1)} dB</output>
     <label className="desk-pan"><small>Pan {t.pan===0?"C":t.pan<0?"L":"R"} {t.pan===0?"":Math.round(Math.abs(t.pan)*100)}</small><input type="range" min={-1} max={1} step={.01} value={t.pan} disabled={disabled} aria-label={`Pan canal ${i+1}`} onChange={e=>onChange(t.id,{pan:+e.target.value})}/></label>
     <div className="desk-switches"><button aria-label={`Mute canal ${i+1}`} aria-pressed={t.mute} disabled={disabled} onClick={()=>onChange(t.id,{mute:!t.mute})}>M</button><button aria-label={`Solo canal ${i+1}`} aria-pressed={t.solo} disabled={disabled} onClick={()=>onChange(t.id,{solo:!t.solo})}>S</button></div>
     <button className="desk-inspect" onClick={()=>onInspect(t.id)}>Editar / FX</button>
    </article>})}
   </div>
  </>}
  <small className="desk-note">Vista general sincronizada con el arreglo. Selecciona un clip o canal para editarlo. Medidores de pico de muestra tras fader y ganancia de grupo; no son true peak.</small>
 </section>;
}
