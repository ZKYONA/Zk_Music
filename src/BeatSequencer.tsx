import {chordAtBar,type HarmonyPart,type HarmonyInstrument} from "./audio/zk-next/harmonyEngine";
import {AIProducer} from "./AIProducer";
import {loadDrums} from "./audio/zk-next/drumLoader";
import {SongArrangement} from "./SongArrangement";
import {VirtualPiano} from "./VirtualPiano";
import {SamplerPanel} from "./SamplerPanel";
import {insertExpressive,pruneVelocities,setNoteDuration} from "./audio/zk-next/pianoInput";
import {loadInstruments} from "./audio/zk-next/instrumentLoader";
import {RECORDED_INSTRUMENTS,INSTRUMENT_NAMES,type RecordedInstrument,type DrumKit} from "./audio/zk-next/sequencer";
import {BEAT_GENRES,BEAT_GENRE_NAMES,BEAT_TEMPOS,BEAT_MOODS,BEAT_MOOD_NAMES,suggestBeat,beatPalette,suggestedArrangement,type BeatGenre,type BeatMood} from "./audio/zk-next/beatAssistant";
import {exportMidi} from "./audio/zk-next/midi";
import {useEffect,useRef,useState} from "react";
import {DEFAULT_PATTERN,DEFAULT_MELODY,DRUMS,encodePattern,decodePattern,songBars,bassAtBar,editBassBar,melodyAtBar,editMelodyBar,resetMelodyBar,noteDurationSteps,type Drum,type Pattern,type Melody,type MelodyVoice} from "./audio/zk-next/sequencer";
interface Props{disabled:boolean;onAdd:(item:{name:string;blob:Blob;duration:number;peaks:number[];bpm:number})=>void;onClose:()=>void;onBusyChange:(busy:boolean)=>void}
const names:Record<Drum,string>={kick:"Kick",snare:"Snare",hat:"Hi-hat",clap:"Clap"};
const noteName=(midi:number)=>["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"][midi%12]+(Math.floor(midi/12)-1);
export function BeatSequencer({disabled,onAdd,onClose,onBusyChange}:Props){
 const [pattern,setPattern]=useState<Pattern>(DEFAULT_PATTERN),[busy,setBusy]=useState(false),[error,setError]=useState(""),[url,setUrl]=useState("");
 const [octave,setOctave]=useState(4),[requestedBar,setRequestedBar]=useState(0);
 const editableBars=Math.min(16,songBars(pattern)),editBar=Math.min(requestedBar,editableBars-1);
 const [genre,setGenre]=useState<BeatGenre>("trap"),[root,setRoot]=useState(0),[seed,setSeed]=useState(1);
 const [mood,setMood]=useState<BeatMood>("auto"),[suggestedBpm,setSuggestedBpm]=useState<number|null>(null);
 const [fullSong,setFullSong]=useState(false);
 function suggest(){
  const next=suggestBeat(genre,root,seed,suggestedBpm??BEAT_TEMPOS[genre],mood);
  const {instrument,layer,drumKit,humanize}=beatPalette(genre,mood);
  next.humanize=humanize;next.drumKit=drumKit;
  next.melody={...next.melody!,instrument,layer,layerVolume:24};
  if(fullSong)next.arrangement=suggestedArrangement(genre);
  setPattern(next);setRequestedBar(0);setSeed(x=>x+1);setRendered(null);setError("");
  setPatternMessage(fullSong?"Arreglo de canción sugerido · editable y exportable.":"Patrón sugerido · editable y exportable.");
 }
 const [patternMessage,setPatternMessage]=useState("");
 const melody=melodyAtBar(pattern,editBar);
 const [rendered,setRendered]=useState<{blob:Blob;duration:number;peaks:number[]}|null>(null);
 const worker=useRef<Worker|null>(null);
 const operation=useRef(false);
 function startOperation(){if(operation.current)return false;operation.current=true;setBusy(true);onBusyChange(true);return true;}
 function endOperation(){operation.current=false;onBusyChange(false);if(alive.current)setBusy(false);}
 const alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;worker.current?.terminate();};},[]);
 useEffect(()=>{if(!rendered){setUrl("");return;}const u=URL.createObjectURL(rendered.blob);setUrl(u);return()=>URL.revokeObjectURL(u);},[rendered]);
 function change(patch:Partial<Pattern>){setPattern(p=>({...p,...patch}));setRendered(null);}
 function toggle(d:Drum,i:number){setPattern(p=>({...p,drums:{...p.drums,[d]:p.drums[d].map((v,j)=>j===i?!v:v)}}));setRendered(null);}
 function changeHarmony(patch:Partial<HarmonyPart>){setPattern(old=>({...old,harmony:{...(old.harmony??{enabled:true,instrument:"soft",volume:24,bars:[[48,52,55]]}),...patch}}));setRendered(null);}
 function editChord(notes:number[]){setPattern(old=>{const h=old.harmony;if(!h)return old;const bars=Array.from({length:Math.max(h.bars.length,editBar+1)},(_,i)=>i===editBar?notes:[...chordAtBar(h,i)]);return {...old,harmony:{...h,bars}};});setRendered(null);}
 function changeMelody(patch:Partial<Melody>){setPattern(old=>({...old,melody:{...(old.melody??DEFAULT_MELODY),...patch}}));setRendered(null);}
 function toggleNote(step:number,midi:number){
   setPattern(old=>editMelodyBar(old,editBar,m=>{const steps=m.steps.map((notes,i)=>i!==step?notes:notes.includes(midi)?notes.filter(n=>n!==midi):notes.length<4?[...notes,midi].sort((a,b)=>a-b):notes);return {...m,steps,velocities:pruneVelocities(steps,m.velocities),durations:pruneVelocities(steps,m.durations)};}));setRendered(null);
 }
 function downloadPattern(){
  setError("");setPatternMessage("");
  try{
   const blob=new Blob([encodePattern(pattern)],{type:"application/json"}),u=URL.createObjectURL(blob),a=document.createElement("a");
   a.href=u;a.download=`beat-${pattern.bpm}bpm.zkbeat`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);
   setPatternMessage("Patrón editable exportado.");
  }catch(e){setError(e instanceof Error?e.message:"No se pudo guardar el patrón.");}
 }
 function downloadMidi(){
  setError("");setPatternMessage("");
  try{
   const bytes=exportMidi(pattern),blob=new Blob([bytes.buffer as ArrayBuffer],{type:"audio/midi"}),u=URL.createObjectURL(blob),a=document.createElement("a");
   a.href=u;a.download=`beat-${pattern.bpm}bpm.mid`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);
   setPatternMessage("MIDI exportado: notas y tempo, sin audio sintetizado.");
  }catch(e){setError(e instanceof Error?e.message:"No se pudo exportar MIDI.");}
 }
 async function importPattern(file:File|undefined){
  if(!file||!startOperation())return;setError("");setPatternMessage("");
  try{if(file.size>65536)throw new Error("Archivo de patrón demasiado grande.");const next=decodePattern(await file.text());if(!alive.current)return;setPattern(next);setRequestedBar(0);setRendered(null);setPatternMessage("Patrón editable restaurado.");}
  catch(e){if(alive.current)setError(e instanceof Error?e.message:"No se pudo importar el patrón.");}
  finally{endOperation();}
 }
 async function generate(add:boolean){
  if(!startOperation())return;setError("");
  try{
   let result=rendered;
   if(!result){const ids=[...(pattern.melody?.enabled?[pattern.melody.instrument,pattern.melody.layer]:[]),...(pattern.harmony?.enabled&&pattern.harmony.volume>0&&pattern.harmony.instrument!=="soft"?[pattern.harmony.instrument]:[])];const banks=await loadInstruments(ids,pattern.melody?.sampleId,pattern.melody?.sampleIds);const drums=await loadDrums(pattern.drumKit??"synth");if(!alive.current)return;result=await new Promise<NonNullable<typeof rendered>>((resolve,reject)=>{
    const w=new Worker(new URL("./audio/zk-next/sequence.worker.ts",import.meta.url),{type:"module"});worker.current=w;
    const timer=setTimeout(()=>finish(new Error("Tiempo de render excedido.")),60000);
    function finish(error?:Error,value?:NonNullable<typeof rendered>){clearTimeout(timer);w.terminate();worker.current=null;if(error)reject(error);else resolve(value!);}
    w.onmessage=e=>e.data.ok?finish(undefined,{blob:new Blob([e.data.wav],{type:"audio/wav"}),duration:e.data.analysis.duration,peaks:e.data.analysis.peaks}):finish(new Error(e.data.error));
    w.onerror=()=>finish(new Error("No se pudo generar el patrón."));
    try{w.postMessage({pattern,banks,drums});}catch(e){finish(e instanceof Error?e:new Error(String(e)));}
   });}
   if(!alive.current)return;
   setRendered(result);
   if(add)onAdd({name:`${pattern.arrangement?"Canción":"Beat"} ${pattern.bpm} BPM`,...result,bpm:pattern.bpm});
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:"No se pudo generar.");}finally{endOperation();}
 }
 return <section className="beat-sequencer" aria-label="Secuenciador de instrumentos">
  <div className="panel-heading"><div><p className="eyebrow">PRODUCCIÓN · SÍNTESIS LOCAL</p><h2>Beat Lab</h2></div><button className="ghost-button" disabled={busy} onClick={onClose}>Cerrar Beat Lab</button></div>
  <p className="quality-note">Programa un compás de 16 pasos con batería, bajo y melodías. Incluye instrumentos grabados disponibles sin conexión, síntesis local y capas combinables. <a href={`${import.meta.env.BASE_URL}instruments/CREDITS.txt`} download>Créditos y licencias de instrumentos</a>.</p>
  <section className="creative-assist" aria-label="Asistente de beats"><p className="eyebrow">ZK CREATIVE / BEAT</p><h3>Inspírate con un patrón</h3><div className="controls-grid">
    <label className="control"><span><strong>Género</strong></span><select aria-label="Género sugerido" disabled={busy} value={genre} onChange={e=>setGenre(e.target.value as BeatGenre)}>{BEAT_GENRES.map(g=><option key={g} value={g}>{BEAT_GENRE_NAMES[g]}</option>)}</select></label>
    <label className="control"><span><strong>Tonalidad</strong></span><select aria-label="Tonalidad sugerida" disabled={busy} value={root} onChange={e=>setRoot(+e.target.value)}>{Array.from({length:12},(_,i)=><option key={i} value={i}>{noteName(60+i).slice(0,-1)}</option>)}</select></label>
    <label className="control"><span><strong>Emoción</strong></span><select aria-label="Emoción sugerida" disabled={busy} value={mood} onChange={e=>setMood(e.target.value as BeatMood)}>{BEAT_MOODS.map(m=><option key={m} value={m}>{BEAT_MOOD_NAMES[m]}</option>)}</select></label>
    <label className="control"><span><strong>Tempo sugerido</strong><output>{suggestedBpm??BEAT_TEMPOS[genre]} BPM</output></span><input aria-label="Tempo sugerido" type="range" min={60} max={200} disabled={busy} value={suggestedBpm??BEAT_TEMPOS[genre]} onChange={e=>setSuggestedBpm(+e.target.value)}/><button type="button" className="ghost-button" disabled={busy||suggestedBpm===null} onClick={()=>setSuggestedBpm(null)}>Tempo del género</button></label>
    <label className="toggle-row"><input type="checkbox" aria-label="Sugerir arreglo de canción" checked={fullSong} disabled={busy} onChange={e=>setFullSong(e.target.checked)}/><span>Crear arreglo de canción con secciones</span></label>
    <button className="primary-button" disabled={busy} onClick={suggest}>Sugerir beat editable</button></div><small>Genera batería, bajo y acordes según género, emoción y tempo, con dos instrumentos grabados y variación humana. Asistente procedural local, sin IA generativa externa. Reemplaza el patrón actual; puedes editar cada nota.</small></section>
  <AIProducer disabled={busy||disabled} onBusyChange={value=>{if(value)startOperation();else endOperation();}} onApply={next=>{setPattern(next);setRequestedBar(0);setRendered(null);setError("");}}/>
  <div className="mix-project-bar"><button className="ghost-button" disabled={busy} onClick={downloadPattern}>Exportar patrón .zkbeat</button><button className="ghost-button" disabled={busy} onClick={downloadMidi}>Exportar MIDI</button><label className="control"><span><strong>Importar patrón editable</strong></span><input aria-label="Importar patrón ZK" type="file" accept=".zkbeat" disabled={busy} onChange={e=>{void importPattern(e.target.files?.[0]);e.target.value="";}}/></label></div>
  {patternMessage&&<small role="status">{patternMessage}</small>}
  <SongArrangement pattern={pattern} disabled={busy} onChange={change}/>
  <div className="controls-grid">
   <label className="control"><span><strong>Tempo</strong><output>{pattern.bpm} BPM</output></span><input aria-label="Tempo del beat" type="range" min={60} max={200} value={pattern.bpm} disabled={busy} onChange={e=>change({bpm:+e.target.value})}/></label>
   <label className="control"><span><strong>Compases</strong></span><select aria-label="Compases del beat" value={pattern.bars} disabled={busy||!!pattern.arrangement} onChange={e=>change({bars:+e.target.value})}>{[1,2,4,8,16].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
   <label className="control"><span><strong>Interpretación humana</strong><output>{pattern.humanize??0}%</output></span><input aria-label="Humanización del beat" type="range" min={0} max={100} value={pattern.humanize??0} disabled={busy} onChange={e=>change({humanize:+e.target.value})}/></label>
   <label className="control"><span><strong>Swing</strong><output>{pattern.swing}%</output></span><input type="range" min={0} max={50} value={pattern.swing} disabled={busy} onChange={e=>change({swing:+e.target.value})}/></label>
  </div>
  <section className="creative-assist" aria-label="Sonidos de batería"><p className="eyebrow">ZK INSTRUMENTS / DRUMS</p><h3>Kit de percusión</h3>
   <label className="control"><span><strong>Sonido</strong></span><select aria-label="Kit de batería" disabled={busy} value={pattern.drumKit??"synth"} onChange={e=>change({drumKit:e.target.value as DrumKit})}><option value="synth">Batería electrónica sintetizada</option><option value="808">TR-808 · muestras de caja de ritmos</option><option value="acoustic">Batería acústica · bombo, caja y hi-hat + clap 808</option></select></label>
   <div className="controls-grid">{DRUMS.map(d=><label className="control" key={d}><span><strong>{names[d]}</strong><output>{pattern.drumLevels?.[d]??100}%</output></span><input aria-label={`Nivel de ${names[d]}`} type="range" min={0} max={100} value={pattern.drumLevels?.[d]??100} disabled={busy} onChange={e=>change({drumLevels:{kick:100,snare:100,hat:100,clap:100,...pattern.drumLevels,[d]:+e.target.value}})}/></label>)}</div>
   <small>La batería acústica alterna muestras de bombo y hi-hat. El clap del kit acústico procede de la TR-808. Todos los sonidos se procesan localmente.</small>
  </section>
  <div className="beat-grid-scroll"><div className="beat-grid">
   <span/><div className="beat-step-labels">{Array.from({length:16},(_,i)=><small key={i}>{i+1}</small>)}</div>
   {DRUMS.map(d=><div className="beat-row" key={d}><strong>{names[d]}</strong><div className="beat-steps">{pattern.drums[d].map((v,i)=><button key={i} disabled={busy} aria-label={`${names[d]} paso ${i+1}`} aria-pressed={v} className={`beat-step ${v?"on":""} ${i%4===0?"downbeat":""}`} onClick={()=>toggle(d,i)} />)}</div></div>)}
  </div></div>
  <label className="toggle-row"><input type="checkbox" checked={pattern.bass} disabled={busy} onChange={e=>change({bass:e.target.checked})}/><span>Bajo melódico sintetizado</span></label>
  {pattern.bass&&<><small>{pattern.bassBars?"Bajo del compás de edición "+(editBar+1):"Bajo común a todos los compases"}</small><div className="bass-grid">{bassAtBar(pattern,editBar).map((n,i)=><label key={i}><small>{i+1}</small><select aria-label={`Nota bajo paso ${i+1}`} disabled={busy} value={n??""} onChange={e=>{const n=e.target.value===""?null:+e.target.value;setPattern(p=>editBassBar(p,p.bassBars?editBar:0,i,n));setRendered(null);}}><option value="">—</option>{Array.from({length:25},(_,j)=>36+j).map(m=><option key={m} value={m}>{noteName(m)}</option>)}</select></label>)}</div></>}
  <section className="creative-assist" aria-label="ZK Harmonic Intelligence"><h3>Armonía independiente</h3><label className="toggle-row"><input type="checkbox" aria-label="Activar armonía independiente" checked={!!pattern.harmony?.enabled} disabled={busy} onChange={e=>changeHarmony({enabled:e.target.checked})}/><span>Acordes de acompañamiento</span></label>
  {pattern.harmony?.enabled&&<><div className="controls-grid"><label className="control"><span>Instrumento de armonía</span><select aria-label="Instrumento de armonía" value={pattern.harmony.instrument} disabled={busy} onChange={e=>changeHarmony({instrument:e.target.value as HarmonyInstrument})}><option value="soft">Pad suave</option><option value="piano">Piano multicapa</option><option value="guitar">Guitarra multicapa</option></select></label><label className="control"><span>Volumen de armonía <output>{pattern.harmony.volume}%</output></span><input type="range" aria-label="Volumen de armonía" min={0} max={100} value={pattern.harmony.volume} disabled={busy} onChange={e=>changeHarmony({volume:+e.target.value})}/></label></div>
  <p>Compás {editBar+1} · {chordAtBar(pattern.harmony,editBar).map(noteName).join(" – ")||"Silencio"}</p>
  <label className="control"><span>Compás de armonía</span><select aria-label="Compás de armonía" value={editBar} disabled={busy} onChange={e=>setRequestedBar(+e.target.value)}>{Array.from({length:editableBars},(_,i)=><option key={i} value={i}>{i+1}</option>)}</select></label>
  {chordAtBar(pattern.harmony,editBar).length===3&&<div className="controls-grid">{chordAtBar(pattern.harmony,editBar).map((note,i)=><label className="control" key={i}><span>Voz {i+1}</span><select aria-label={"Nota de acorde "+(i+1)} value={note} disabled={busy} onChange={e=>editChord(chordAtBar(pattern.harmony!,editBar).map((n,j)=>j===i?+e.target.value:n).sort((a,b)=>a-b))}>{Array.from({length:29},(_,n)=>n+48).filter(n=>n===note||!chordAtBar(pattern.harmony!,editBar).includes(n)).map(n=><option key={n} value={n}>{noteName(n)}</option>)}</select></label>)}</div>}
  <div className="editor-actions"><button className="ghost-button" disabled={busy} onClick={()=>editChord([])}>Silenciar acorde</button><button className="ghost-button" disabled={busy} onClick={()=>editChord([48,52,55])}>Restaurar tríada de Do mayor</button></div><small>Neural Composer PRO crea inversiones diatónicas automáticamente. Cambiar notas de bajo o melodía no recalcula el acorde. WAV: junto a los instrumentos. MIDI: canal separado.</small></>}
  </section>
  <label className="toggle-row"><input type="checkbox" checked={melody.enabled} disabled={busy} onChange={e=>changeMelody({enabled:e.target.checked})}/><span>Piano roll polifónico</span><small>Hasta cuatro notas por paso; tres octavas, 16 pasos.</small></label>
  {melody.enabled&&<section className="melody-lab" aria-label="Piano roll">
   <section className="creative-assist" aria-label="Compases melódicos"><h3>Frases y variaciones</h3><label className="control"><span><strong>Compás de edición</strong><output>{editBar===0?"Frase principal":pattern.melodyBars?.[String(editBar)]?"Variación independiente":"Repite frase principal"}</output></span><select aria-label="Compás melódico" value={editBar} disabled={busy} onChange={e=>setRequestedBar(+e.target.value)}>{Array.from({length:editableBars},(_,i)=><option key={i} value={i}>Compás {i+1}{i>0&&pattern.melodyBars?.[String(i)]?" · variación":""}</option>)}</select></label><div className="editor-actions"><button className="ghost-button" disabled={busy||editBar===0} onClick={()=>{setPattern(old=>editMelodyBar(old,editBar,()=>melodyAtBar(old,editBar-1)));setRendered(null);}}>Copiar compás anterior</button><button className="ghost-button" disabled={busy||editBar===0||!pattern.melodyBars?.[String(editBar)]} onClick={()=>{setPattern(old=>resetMelodyBar(old,editBar));setRendered(null);}}>Volver a frase principal</button></div><small>Edita hasta 16 compases de melodía independientes. Sin variación, se repite el primero. Instrumento, volumen y tempo se comparten. La batería conserva su patrón; el bajo puede variar en los arreglos IA; las secciones del arreglo siguen aplicando sus cambios de densidad.</small></section>
   <div className="controls-grid">
    <label className="control"><span><strong>Instrumento grabado</strong></span><select aria-label="Instrumento grabado principal" disabled={busy} value={melody.instrument??""} onChange={e=>changeMelody({instrument:e.target.value?e.target.value as RecordedInstrument:undefined,sampleId:undefined,sampleIds:undefined})}><option value="">Sintetizador</option>{melody.instrument==="custom"&&<option value="custom">Sampler personal</option>}{RECORDED_INSTRUMENTS.filter(id=>id!=="custom").map(id=><option key={id} value={id}>{INSTRUMENT_NAMES[id]}</option>)}</select></label>
    <label className="control"><span><strong>Combinar con</strong></span><select aria-label="Instrumento de capa" disabled={busy} value={melody.layer??""} onChange={e=>changeMelody({layer:e.target.value?e.target.value as RecordedInstrument:undefined})}><option value="">Sin capa</option>{RECORDED_INSTRUMENTS.filter(id=>id!=="custom").map(id=><option key={id} value={id}>{INSTRUMENT_NAMES[id]}</option>)}</select></label>
    <label className="toggle-row"><input type="checkbox" aria-label="Articulación legato" checked={!!melody.legato} disabled={busy} onChange={e=>changeMelody({legato:e.target.checked})}/><span>Legato · unir notas de viento y cuerdas</span><small>Solo frases monofónicas conectadas dentro del compás. No afecta piano, guitarra, acordes ni pausas intencionales.</small></label>
    {melody.layer&&<label className="control"><span><strong>Nivel de capa</strong><output>{melody.layerVolume??35}%</output></span><input aria-label="Volumen de capa" type="range" min={0} max={100} disabled={busy} value={melody.layerVolume??35} onChange={e=>changeMelody({layerVolume:+e.target.value})}/></label>}
    <label className="control"><span><strong>Sintetizador alternativo</strong></span><select aria-label="Instrumento melódico" disabled={busy} value={melody.voice} onChange={e=>changeMelody({voice:e.target.value as MelodyVoice})}><option value="keys">Teclas · síntesis aditiva</option><option value="pluck">Pluck</option><option value="soft">Suave</option></select></label>
    <label className="control"><span><strong>Octava visible</strong></span><select aria-label="Octava del piano roll" disabled={busy} value={octave} onChange={e=>setOctave(+e.target.value)}>{[3,4,5].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
    <label className="control"><span><strong>Duración de nota</strong></span><select aria-label="Duración de nota" disabled={busy} value={melody.length} onChange={e=>changeMelody({length:+e.target.value as Melody["length"]})}><option value={1}>1 paso</option><option value={2}>2 pasos</option><option value={4}>4 pasos</option></select></label>
    <label className="control"><span><strong>Volumen melódico</strong><output>{melody.volume}%</output></span><input aria-label="Volumen melódico" type="range" min={0} max={100} disabled={busy} value={melody.volume} onChange={e=>changeMelody({volume:+e.target.value})}/></label>
   </div>
   <SamplerPanel disabled={busy} selected={melody.instrument==="custom"?melody.sampleId:undefined} extras={melody.instrument==="custom"?melody.sampleIds??[]:[]} onSelect={id=>changeMelody({instrument:id?"custom":undefined,sampleId:id,sampleIds:undefined})} onExtras={ids=>changeMelody({sampleIds:ids.length?ids:undefined})}/>
   <VirtualPiano key={editBar} melody={melody} octave={octave} bpm={pattern.bpm} disabled={busy||disabled} onDuration={(step,note,duration)=>{setPattern(old=>editMelodyBar(old,editBar,m=>setNoteDuration(m,step,note,duration)));setRendered(null);}} onInsert={(step,note,velocity)=>{setPattern(old=>editMelodyBar(old,editBar,m=>insertExpressive(m,step,note,velocity)));setRendered(null);}}/>
   <div className="beat-grid-scroll"><div className="beat-grid melody-grid"><span/><div className="beat-step-labels">{melody.steps.map((notes,i)=><small key={i}>{i+1}<span className="step-polyphony">{notes.length}/4</span></small>)}</div>
    {Array.from({length:12},(_,i)=>(octave+1)*12+11-i).map(midi=><div className="beat-row" key={midi}><strong className={noteName(midi).includes("♯")?"sharp-key":"white-key"}>{noteName(midi)}</strong><div className="beat-steps">{melody.steps.map((notes,i)=><button key={i} disabled={busy||(!notes.includes(midi)&&notes.length>=4)} aria-label={`${noteName(midi)} paso ${i+1}`} aria-pressed={notes.includes(midi)} title={notes.includes(midi)?`${noteDurationSteps(melody,i,midi).toFixed(2)} pasos · intensidad ${melody.velocities?.[i+":"+midi]??127}`:undefined} className={`beat-step ${notes.includes(midi)?"on":""} ${i%4===0?"downbeat":""}`} onClick={()=>toggleNote(i,midi)}/>)}</div></div>)}
   </div></div>
   <button className="ghost-button" disabled={busy} onClick={()=>{setPattern(old=>editMelodyBar(old,editBar,m=>({...m,steps:Array.from({length:16},()=>[]),velocities:undefined,durations:undefined})));setRendered(null);}}>Limpiar melodía</button>
  </section>}
  <div className="editor-actions"><button className="ghost-button" disabled={busy} onClick={()=>{setPattern(DEFAULT_PATTERN);setRequestedBar(0);setRendered(null);}}>Patrón inicial</button><button className="ghost-button" disabled={busy} onClick={()=>change({drums:{kick:Array(16).fill(false),snare:Array(16).fill(false),hat:Array(16).fill(false),clap:Array(16).fill(false)},notes:Array(16).fill(null),bassBars:undefined,harmony:undefined,melodyBars:undefined,melody:{...(pattern.melody??DEFAULT_MELODY),steps:Array.from({length:16},()=>[]),velocities:undefined,durations:undefined}})}>Limpiar patrón</button><button className="ghost-button" disabled={busy} onClick={()=>void generate(false)}>Generar preview del beat</button><button className="primary-button" disabled={busy||disabled} onClick={()=>void generate(true)}>{busy?"Generando…":"Añadir beat al mezclador"}</button></div>
  {rendered&&url&&<div className="editor-preview"><audio controls loop={!pattern.arrangement} src={url} preload="metadata"/><small>{rendered.duration.toFixed(2)} s · WAV 24 bits / 48 kHz</small></div>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
