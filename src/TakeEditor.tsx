import {NeuralVoicePanel} from "./NeuralVoicePanel";
import {VocalPitchEditor} from "./VocalPitchEditor";
import {useEffect,useRef,useState} from "react";
import type {RecordedTake} from "./TakeLibrary";
import {editAudio,type EditedAudio} from "./audio/zk-next/editClient";
import type {EditOptions} from "./audio/zk-next/pcm";
interface Props {take:RecordedTake;onClose:()=>void;onSave:(result:EditedAudio)=>Promise<void>}
export function TakeEditor({take,onClose,onSave}:Props){
  const duration=Math.max(.001,take.duration);
  const defaults:EditOptions={start:0,end:duration,fadeIn:0,fadeOut:0,gainDb:0,normalize:false};
  const [options,setOptions]=useState<EditOptions>(defaults);
  const [preview,setPreview]=useState<EditedAudio|null>(null);
  const [url,setUrl]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [dirty,setDirty]=useState(true);
  const lock=useRef(false);
  useEffect(()=>{if(!preview)return;const objectUrl=URL.createObjectURL(preview.blob);setUrl(objectUrl);return()=>URL.revokeObjectURL(objectUrl);},[preview]);
  function set<K extends keyof EditOptions>(key:K,value:EditOptions[K]){setOptions(old=>({...old,[key]:value}));setDirty(true);}
  async function render(save:boolean){
    if(lock.current)return;lock.current=true;setBusy(true);setError("");
    try{const result=!dirty&&preview?preview:await editAudio(take.blob,options);setPreview(result);setDirty(false);if(save)await onSave(result);}
    catch(reason){setError(reason instanceof Error?reason.message:"No se pudo editar la toma.");}
    finally{lock.current=false;setBusy(false);}
  }
  const valid=options.end>options.start && options.start>=0 && options.end<=duration+.001 && (!options.noise || (options.noise.duration>=.2 && options.noise.start+options.noise.duration<=duration+.0001));
  return <section className="panel take-editor" aria-label="Editor de toma">
    <div className="panel-heading"><div><p className="eyebrow">EDICIÓN NO DESTRUCTIVA</p><h2>{take.name}</h2></div><button className="ghost-button" disabled={busy} onClick={onClose}>Cerrar editor</button></div>
    <div className="editor-waveform" role="img" aria-label="Selección de audio">
      {take.peaks.map((peak,i)=><span key={i} className={(i+.5)*duration/take.peaks.length>=options.start&&(i+.5)*duration/take.peaks.length<=options.end?"included":"excluded"} style={{height:`${Math.max(3,peak*100)}%`}}/>)}
    </div>
    <div className="controls-grid">
      <label className="control"><span><strong>Inicio</strong><output>{options.start.toFixed(2)} s</output></span><input aria-label="Inicio del recorte" type="range" min={0} max={duration} step={.01} value={options.start} disabled={busy} onChange={e=>set("start",Math.min(+e.target.value,options.end-.001))}/></label>
      <label className="control"><span><strong>Final</strong><output>{options.end.toFixed(2)} s</output></span><input aria-label="Final del recorte" type="range" min={0} max={duration} step={.01} value={options.end} disabled={busy} onChange={e=>set("end",Math.max(+e.target.value,options.start+.001))}/></label>
      {(["fadeIn","fadeOut"] as const).map((key)=><label className="control" key={key}><span><strong>{key==="fadeIn"?"Fade entrada":"Fade salida"}</strong><output>{options[key].toFixed(2)} s</output></span><input type="range" min={0} max={Math.min(3,duration)} step={.01} disabled={busy} value={options[key]} onChange={e=>set(key,+e.target.value)}/></label>)}
      <label className="control"><span><strong>Ganancia</strong><output>{options.gainDb} dB</output></span><input aria-label="Ganancia de edición" type="range" min={-36} max={18} step={.5} disabled={busy} value={options.gainDb} onChange={e=>set("gainDb",+e.target.value)}/></label>
      <label className="toggle-row"><input type="checkbox" disabled={busy} checked={options.normalize} onChange={e=>set("normalize",e.target.checked)}/><span>Normalizar pico a -1 dBFS</span><small>No es masterización LUFS; aumento limitado a 24 dB.</small></label>
    </div>
    <NeuralVoicePanel blob={take.blob} duration={duration} disabled={busy} onBusy={setBusy} onSave={onSave}/>
    <VocalPitchEditor blob={take.blob} duration={duration} disabled={busy} edits={options.pitchEdits??[]} onChange={edits=>set("pitchEdits",edits)} onBusy={setBusy}/>
    <section className="creative-assist" aria-label="Asistente vocal adaptativo">
      <p className="eyebrow">ZK CREATIVE / VOZ</p><h3>Mejora vocal automática</h3>
      <label className="control"><span><strong>Estilo de limpieza y dinámica</strong></span><select aria-label="Mejora vocal automática" disabled={busy} value={options.vocalAssist??"off"} onChange={e=>set("vocalAssist",e.target.value==="off"?undefined:e.target.value as EditOptions["vocalAssist"])}><option value="off">Desactivada</option><option value="natural">Natural · ligera</option><option value="clean">Estudio · limpieza adaptativa</option><option value="punch">Urbana · dinámica marcada</option></select></label>
      <p className="quality-note">Analiza niveles, aplica pasa-altos, expansión de zonas silenciosas si detecta separación de niveles, compresión y compensación de ganancia. Úsalo en voz aislada. DSP adaptativo local, no IA neuronal ni separación de instrumentos. La toma original se conserva.</p>
      {!dirty&&preview?.vocalReport&&<div className="assist-metrics"><span>RMS entrada <strong>{preview.vocalReport.inputRmsDb.toFixed(1)} dBFS</strong></span><span>RMS procesado <strong>{preview.vocalReport.outputRmsDb.toFixed(1)} dBFS</strong></span><span>Compresión máx. <strong>{preview.vocalReport.compressionDb.toFixed(1)} dB</strong></span><span>Expansor <strong>{preview.vocalReport.gateActive?"Activado":"No necesario"}</strong></span></div>}
    </section>
    <section className="correction-controls" aria-label="Limpieza espectral">
      <label className="toggle-row"><input type="checkbox" checked={!!options.noise} disabled={busy||duration<.2} onChange={e=>set("noise",e.target.checked?{start:0,duration:Math.min(.5,duration),reductionDb:12}:undefined)}/><span>Reducción espectral de ruido</span><small>Selecciona una muestra que contenga solo ruido ambiente, sin voz ni música. Limpieza offline; no separa instrumentos ni elimina reverberación.</small></label>
      {options.noise&&<div className="controls-grid">
        <label className="control"><span><strong>Inicio de muestra</strong><output>{options.noise.start.toFixed(2)} s</output></span><input aria-label="Inicio de muestra de ruido" type="number" min={0} max={Math.max(0,duration-options.noise.duration)} step={.01} value={options.noise.start} disabled={busy} onChange={e=>set("noise",{...options.noise!,start:Math.max(0,Math.min(duration-options.noise!.duration,+e.target.value||0))})}/></label>
        <label className="control"><span><strong>Duración de muestra</strong><output>{options.noise.duration.toFixed(2)} s</output></span><input aria-label="Duración de muestra de ruido" type="number" min={.2} max={Math.min(3,duration-options.noise.start)} step={.01} value={options.noise.duration} disabled={busy} onChange={e=>set("noise",{...options.noise!,duration:Math.max(.2,Math.min(3,duration-options.noise!.start,+e.target.value||.2))})}/></label>
        <label className="control"><span><strong>Reducción máxima</strong><output>{options.noise.reductionDb} dB</output></span><input aria-label="Reducción máxima de ruido" type="range" min={0} max={24} step={1} value={options.noise.reductionDb} disabled={busy} onChange={e=>set("noise",{...options.noise!,reductionDb:+e.target.value})}/></label>
      </div>}
    </section>
    <section className="correction-controls" aria-label="Armonía vocal">
      <label className="toggle-row"><input type="checkbox" checked={!!options.harmony} disabled={busy} onChange={e=>set("harmony",e.target.checked?{semitones:7,mix:30,double:false}:undefined)}/><span>Armonía y doblaje experimental</span><small>Transposición de una voz secundaria en intervalos fijos. No sigue automáticamente la escala ni conserva formantes. Úsala sobre una voz aislada.</small></label>
      {options.harmony&&<div className="controls-grid">
        <label className="control"><span><strong>Intervalo</strong></span><select aria-label="Intervalo de armonía" disabled={busy} value={options.harmony.semitones} onChange={e=>set("harmony",{...options.harmony!,semitones:+e.target.value})}>{[[-12,"Octava inferior"],[-7,"Quinta inferior"],[-5,"Cuarta inferior"],[-4,"Tercera mayor inferior"],[-3,"Tercera menor inferior"],[0,"Unísono"],[3,"Tercera menor superior"],[4,"Tercera mayor superior"],[5,"Cuarta superior"],[7,"Quinta superior"],[12,"Octava superior"]].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label className="control"><span><strong>Mezcla de armonía</strong><output>{options.harmony.mix}%</output></span><input aria-label="Mezcla de armonía" type="range" min={0} max={100} step={1} value={options.harmony.mix} disabled={busy} onChange={e=>set("harmony",{...options.harmony!,mix:+e.target.value})}/></label>
        <label className="toggle-row"><input type="checkbox" disabled={busy} checked={options.harmony.double} onChange={e=>set("harmony",{...options.harmony!,double:e.target.checked})}/><span>Doblaje con modulación corta</span></label>
      </div>}
    </section>
    <div className="editor-actions"><button className="ghost-button" disabled={busy} onClick={()=>{setOptions(defaults);setDirty(true);}}>Restablecer</button><button className="ghost-button" disabled={busy||!valid} onClick={()=>void render(false)}>Preescuchar edición</button><button className="primary-button" disabled={busy||!valid} onClick={()=>void render(true)}>{busy?"Procesando…":"Guardar copia WAV"}</button></div>
    {preview&&url&&<div className="editor-preview"><audio controls src={url} preload="metadata"/><small>{dirty?"Previsualización anterior · vuelve a procesar":`Pico ${preview.stats.peakDb.toFixed(1)} dBFS · RMS ${preview.stats.rmsDb.toFixed(1)} dBFS · ${preview.analysis.duration.toFixed(2)} s`}</small></div>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
