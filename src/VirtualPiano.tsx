import {useEffect,useRef,useState} from "react";
import {PIANO_KEYS,keyboardNote,midiNoteOn,midiNoteOff,pianoName,liveStep,heldSteps} from "./audio/zk-next/pianoInput";
import {PianoAudition} from "./audio/zk-next/pianoAudition";
import {noteDurationSteps,type Melody} from "./audio/zk-next/sequencer";
interface Props{melody:Melody;octave:number;bpm:number;disabled:boolean;onInsert:(step:number,note:number,velocity:number)=>void;onDuration:(step:number,note:number,duration:number)=>void}
export function VirtualPiano({melody,octave,bpm,disabled,onInsert,onDuration}:Props){
 const [record,setRecord]=useState(false),[step,setStep]=useState(0),[last,setLast]=useState(""),[message,setMessage]=useState(""),[connected,setConnected]=useState(false);
 const [live,setLive]=useState(false),[livePosition,setLivePosition]=useState(0);
 const clock=useRef<{start:number;bpm:number}|null>(null),timer=useRef<ReturnType<typeof setInterval>|null>(null),keyboard=useRef<HTMLDivElement|null>(null);
 const held=useRef(new Map<string,{step:number;note:number;started:number;bpm:number}>());
 function release(key:string,now=performance.now()){const h=held.current.get(key);if(!h)return;held.current.delete(key);latest.current.onDuration(h.step,h.note,heldSteps(Math.max(0,now-h.started),h.bpm));}
 function stopLive(commit=true){const c=clock.current;if(commit&&c){const end=Math.min(performance.now(),c.start+240000/c.bpm);for(const key of held.current.keys())release(key,end);}held.current.clear();clock.current=null;if(timer.current!==null)clearInterval(timer.current);timer.current=null;setLive(false);}
 function startLive(){stopLive();clock.current={start:performance.now(),bpm};setLive(true);setLivePosition(0);setRecord(false);setMessage("Grabando un compás: toca ahora.");keyboard.current?.focus();timer.current=setInterval(()=>{const c=clock.current;if(!c)return;const n=liveStep(performance.now()-c.start,c.bpm);if(n===null){stopLive();setMessage("Compás grabado · puedes editar las notas.");}else setLivePosition(n);},25);}
 const player=useRef<PianoAudition|null>(null),midi=useRef<MIDIAccess|null>(null),inputs=useRef<MIDIInput[]>([]),mounted=useRef(false);
 const latest=useRef({melody,disabled,record,step,onInsert,onDuration});latest.current={melody,disabled,record,step,onInsert,onDuration};
 function hit(note:number,velocity=.8,key?:string){
  const p=latest.current;if(p.disabled)return;
  setLast(pianoName(note));
  const c=clock.current,recordStep=c?liveStep(performance.now()-c.start,c.bpm):p.record?p.step:null;
  if(recordStep!==null){if(note<48||note>83)setMessage("Para grabar, usa notas entre C3 y B5.");else if(p.melody.steps[recordStep].length>=4&&!p.melody.steps[recordStep].includes(note))setMessage("El paso admite hasta cuatro notas.");else{if(c&&key){release(key);held.current.set(key,{step:recordStep,note,started:performance.now(),bpm:c.bpm});}p.onInsert(recordStep,note,velocity);if(!c)setMessage("");}}
  player.current??=new PianoAudition();
  void player.current.play(note,velocity,p.melody.instrument,p.melody.voice,p.melody.volume,p.melody.sampleId,p.melody.sampleIds).catch(e=>{if(mounted.current)setMessage(e instanceof Error?e.message:"No se pudo reproducir.");});
 }
 const hitRef=useRef(hit);hitRef.current=hit;
 function detach(){for(const input of inputs.current)input.onmidimessage=null;inputs.current=[];if(midi.current)midi.current.onstatechange=null;midi.current=null;}
 async function connect(){
  if(!navigator.requestMIDIAccess){setMessage("Web MIDI no está disponible en este navegador. Usa el piano virtual.");return;}
  try{
   const access=await navigator.requestMIDIAccess({sysex:false});if(!mounted.current)return;detach();midi.current=access;
   const refresh=()=>{for(const input of inputs.current)input.onmidimessage=null;inputs.current=Array.from(access.inputs.values());for(const input of inputs.current)input.onmidimessage=e=>{if(e.data){const n=midiNoteOn(e.data),off=midiNoteOff(e.data),prefix=input.id+":"+(e.data[0]&15)+":";if(n)hitRef.current(n.note,n.velocity,prefix+n.note);else if(off!==null)release(prefix+off);}};setConnected(true);setMessage(inputs.current.length?inputs.current.length+" entradas MIDI disponibles.":"Sin dispositivos MIDI; conecta un controlador.");};
   access.onstatechange=refresh;refresh();
  }catch{if(mounted.current)setMessage("No se pudo activar MIDI. Comprueba los permisos del navegador.");}
 }
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;if(timer.current!==null)clearInterval(timer.current);clock.current=null;held.current.clear();detach();player.current?.dispose();player.current=null;};},[]);
 useEffect(()=>{if(disabled){player.current?.stop();stopLive(false);}},[disabled]);
 useEffect(()=>{stopLive();},[bpm]);
 return <section className="creative-assist virtual-piano" aria-label="Piano virtual">
  <p className="eyebrow">ZK INSTRUMENTS / LIVE KEYS</p><h3>Piano virtual</h3>
  <p className="quality-note">Toca con ratón, teclado del PC o controlador MIDI. Usa el instrumento grabado principal seleccionado; sin instrumento grabado, usa síntesis. Graba por pasos o toca durante un compás con cuantización a semicorcheas.</p>
  <div className="editor-actions"><button className="ghost-button" disabled={disabled||connected} onClick={()=>void connect()}>Conectar MIDI</button>{connected&&<button className="ghost-button" onClick={()=>{detach();setConnected(false);setMessage("");}}>Desconectar MIDI</button>}<button className="ghost-button" disabled={disabled} onClick={()=>player.current?.stop()}>Detener notas</button><span aria-live="polite">{last&&"Última nota: "+last}</span></div>
  <div className="editor-actions"><button className={live?"ghost-button":"primary-button"} disabled={disabled} onClick={()=>live?stopLive():startLive()}>{live?"Detener grabación MIDI":"Grabar MIDI en vivo"}</button><output aria-label="Paso MIDI en vivo">{live?`Paso ${livePosition+1}/16`:"Listo"}</output><small>{bpm} BPM · 1 compás · sobregraba las notas existentes.</small></div>
  <div className="beat-steps" aria-hidden="true">{Array.from({length:16},(_,i)=><span key={i} className={`beat-step ${live&&i===livePosition?"on":""}`}>{i+1}</span>)}</div>
  <label className="toggle-row"><input type="checkbox" checked={record} disabled={disabled||live} onChange={e=>setRecord(e.target.checked)}/><span>Insertar notas en el paso seleccionado</span></label>
  {record&&<div className="editor-actions"><button className="ghost-button" disabled={disabled||step===0} onClick={()=>setStep(x=>x-1)}>Paso anterior</button><label className="control"><span><strong>Paso de grabación</strong></span><select aria-label="Paso de grabación" value={step} disabled={disabled} onChange={e=>setStep(+e.target.value)}>{Array.from({length:16},(_,i)=><option key={i} value={i}>{i+1}</option>)}</select></label><button className="ghost-button" disabled={disabled||step===15} onClick={()=>setStep(x=>x+1)}>Paso siguiente</button><small>{melody.steps[step].map(pianoName).join(" · ")||"Sin notas"}</small></div>}
  {record&&melody.steps[step].length>0&&<div className="controls-grid" aria-label="Intensidad de notas del paso">{melody.steps[step].map(note=><label key={note} className="control"><span><strong>{pianoName(note)}</strong><output>{melody.velocities?.[step+":"+note]??127}/127</output></span><input type="range" min={1} max={127} step={1} aria-label={`Intensidad ${pianoName(note)} paso ${step+1}`} disabled={disabled||live} value={melody.velocities?.[step+":"+note]??127} onChange={e=>onInsert(step,note,+e.target.value/127)}/><span>Duración <output>{noteDurationSteps(melody,step,note).toFixed(2)} pasos</output></span><input type="range" min={.25} max={16} step={.05} aria-label={`Duración ${pianoName(note)} paso ${step+1}`} disabled={disabled||live} value={noteDurationSteps(melody,step,note)} onChange={e=>onDuration(step,note,+e.target.value)}/></label>)}</div>}
  <div ref={keyboard} className="piano-keyboard" role="group" aria-label="Teclado musical" tabIndex={0} onKeyDown={e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.repeat||disabled)return;const n=keyboardNote(e.key,octave);if(n!==null){e.preventDefault();hit(n,.8,"pc:"+e.key.toLowerCase());}}} onKeyUp={e=>release("pc:"+e.key.toLowerCase())}>
   {PIANO_KEYS.map((key,i)=>{const note=(octave+1)*12+i;return <button type="button" key={key} className={pianoName(note).includes("♯")?"piano-black":"piano-white"} aria-label={"Tocar "+pianoName(note)} disabled={disabled} onClick={()=>hit(note)}><strong>{pianoName(note)}</strong><small>{key.toUpperCase()}</small></button>;})}
  </div><small>Haz clic en el teclado musical y usa A W S E D F T G Y H U J. Cambia la octava desde el piano roll. La intensidad MIDI se conserva en el patrón y se aplica a WAV y MIDI. Las notas de PC usan intensidad fija. Al grabar con teclado o MIDI se mide cuánto mantienes cada tecla; también puedes editar la duración por nota. La escucha previa aún usa su propia envolvente.</small>
  {message&&<p role="status">{message}</p>}
 </section>;
}
