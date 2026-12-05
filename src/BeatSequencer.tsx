import {useEffect,useRef,useState} from "react";
import {DEFAULT_PATTERN,DRUMS,type Drum,type Pattern} from "./audio/zk-next/sequencer";
interface Props{disabled:boolean;onAdd:(item:{name:string;blob:Blob;duration:number;peaks:number[]})=>void;onClose:()=>void}
const names:Record<Drum,string>={kick:"Kick",snare:"Snare",hat:"Hi-hat",clap:"Clap"};
const noteName=(midi:number)=>["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"][midi%12]+(Math.floor(midi/12)-1);
export function BeatSequencer({disabled,onAdd,onClose}:Props){
 const [pattern,setPattern]=useState<Pattern>(DEFAULT_PATTERN),[busy,setBusy]=useState(false),[error,setError]=useState(""),[url,setUrl]=useState("");
 const [rendered,setRendered]=useState<{blob:Blob;duration:number;peaks:number[]}|null>(null);
 const worker=useRef<Worker|null>(null);
 const alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;worker.current?.terminate();};},[]);
 useEffect(()=>{if(!rendered){setUrl("");return;}const u=URL.createObjectURL(rendered.blob);setUrl(u);return()=>URL.revokeObjectURL(u);},[rendered]);
 function change(patch:Partial<Pattern>){setPattern(p=>({...p,...patch}));setRendered(null);}
 function toggle(d:Drum,i:number){setPattern(p=>({...p,drums:{...p.drums,[d]:p.drums[d].map((v,j)=>j===i?!v:v)}}));setRendered(null);}
 async function generate(add:boolean){
  if(worker.current)return;setError("");setBusy(true);
  try{
   let result=rendered;
   if(!result){result=await new Promise<NonNullable<typeof rendered>>((resolve,reject)=>{
    const w=new Worker(new URL("./audio/zk-next/sequence.worker.ts",import.meta.url),{type:"module"});worker.current=w;
    const timer=setTimeout(()=>finish(new Error("Tiempo de render excedido.")),30000);
    function finish(error?:Error,value?:NonNullable<typeof rendered>){clearTimeout(timer);w.terminate();worker.current=null;if(error)reject(error);else resolve(value!);}
    w.onmessage=e=>e.data.ok?finish(undefined,{blob:new Blob([e.data.wav],{type:"audio/wav"}),duration:e.data.analysis.duration,peaks:e.data.analysis.peaks}):finish(new Error(e.data.error));
    w.onerror=()=>finish(new Error("No se pudo generar el patrón."));
    try{w.postMessage(pattern);}catch(e){finish(e instanceof Error?e:new Error(String(e)));}
   });}
   if(!alive.current)return;
   setRendered(result);
   if(add)onAdd({name:`Beat ${pattern.bpm} BPM`,...result});
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:"No se pudo generar.");}finally{if(alive.current)setBusy(false);}
 }
 return <section className="beat-sequencer" aria-label="Secuenciador de instrumentos">
  <div className="panel-heading"><div><p className="eyebrow">PRODUCCIÓN · SÍNTESIS LOCAL</p><h2>Beat Lab</h2></div><button className="ghost-button" disabled={busy} onClick={onClose}>Cerrar Beat Lab</button></div>
  <p className="quality-note">Programa un compás de 16 pasos. Sintetiza batería y bajo originales sin muestras externas. Repite el patrón y añádelo como pista WAV.</p>
  <div className="controls-grid">
   <label className="control"><span><strong>Tempo</strong><output>{pattern.bpm} BPM</output></span><input aria-label="Tempo del beat" type="range" min={60} max={200} value={pattern.bpm} disabled={busy} onChange={e=>change({bpm:+e.target.value})}/></label>
   <label className="control"><span><strong>Compases</strong></span><select aria-label="Compases del beat" value={pattern.bars} disabled={busy} onChange={e=>change({bars:+e.target.value})}>{[1,2,4,8,16].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
   <label className="control"><span><strong>Swing</strong><output>{pattern.swing}%</output></span><input type="range" min={0} max={50} value={pattern.swing} disabled={busy} onChange={e=>change({swing:+e.target.value})}/></label>
  </div>
  <div className="beat-grid-scroll"><div className="beat-grid">
   <span/><div className="beat-step-labels">{Array.from({length:16},(_,i)=><small key={i}>{i+1}</small>)}</div>
   {DRUMS.map(d=><div className="beat-row" key={d}><strong>{names[d]}</strong><div className="beat-steps">{pattern.drums[d].map((v,i)=><button key={i} disabled={busy} aria-label={`${names[d]} paso ${i+1}`} aria-pressed={v} className={`beat-step ${v?"on":""} ${i%4===0?"downbeat":""}`} onClick={()=>toggle(d,i)} />)}</div></div>)}
  </div></div>
  <label className="toggle-row"><input type="checkbox" checked={pattern.bass} disabled={busy} onChange={e=>change({bass:e.target.checked})}/><span>Bajo melódico sintetizado</span></label>
  {pattern.bass&&<div className="bass-grid">{pattern.notes.map((n,i)=><label key={i}><small>{i+1}</small><select aria-label={`Nota bajo paso ${i+1}`} disabled={busy} value={n??""} onChange={e=>change({notes:pattern.notes.map((v,j)=>j===i?(e.target.value===""?null:+e.target.value):v)})}><option value="">—</option>{Array.from({length:25},(_,j)=>36+j).map(m=><option key={m} value={m}>{noteName(m)}</option>)}</select></label>)}</div>}
  <div className="editor-actions"><button className="ghost-button" disabled={busy} onClick={()=>{setPattern(DEFAULT_PATTERN);setRendered(null);}}>Patrón inicial</button><button className="ghost-button" disabled={busy} onClick={()=>change({drums:{kick:Array(16).fill(false),snare:Array(16).fill(false),hat:Array(16).fill(false),clap:Array(16).fill(false)},notes:Array(16).fill(null)})}>Limpiar patrón</button><button className="ghost-button" disabled={busy} onClick={()=>void generate(false)}>Generar preview del beat</button><button className="primary-button" disabled={busy||disabled} onClick={()=>void generate(true)}>{busy?"Generando…":"Añadir beat al mezclador"}</button></div>
  {rendered&&url&&<div className="editor-preview"><audio controls loop src={url} preload="metadata"/><small>{rendered.duration.toFixed(2)} s · WAV 24 bits / 48 kHz</small></div>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
