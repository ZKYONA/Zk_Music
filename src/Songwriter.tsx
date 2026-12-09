import {useMemo,useState} from "react";
import {analyzeLyricMeter} from "./creative/lyricProsody";
import {draftLyrics,rhymeIdeas,LYRIC_STYLES,LYRIC_MOODS,type LyricStyle,type LyricMood} from "./creative/lyrics";
const MODELS=["qwen2.5:3b","qwen2.5:7b","llama3.2:3b"] as const;
const KEY="zk-songwriter-draft-v1";
export function Songwriter(){
 const [topic,setTopic]=useState(""),[style,setStyle]=useState<LyricStyle>("Trap"),[mood,setMood]=useState<LyricMood>("Superación");
 const [lyrics,setLyrics]=useState(()=>{try{return (localStorage.getItem(KEY)??"").slice(0,12000);}catch{return "";}});
 const [word,setWord]=useState(""),[seed,setSeed]=useState(0),[model,setModel]=useState<typeof MODELS[number]>(MODELS[0]),[busy,setBusy]=useState(false),[status,setStatus]=useState(""),[error,setError]=useState("");
 const [allow,setAllow]=useState(false);
 const rhymes=rhymeIdeas(word);
 const [meterBpm,setMeterBpm]=useState(100),[bars,setBars]=useState<1|2>(1),[delivery,setDelivery]=useState<"melodic"|"rap">("melodic");
 const meter=useMemo(()=>analyzeLyricMeter(lyrics,meterBpm,bars,delivery),[lyrics,meterBpm,bars,delivery]);
 function draft(){if(lyrics.trim()&&!window.confirm("¿Reemplazar el borrador actual? Puedes guardarlo antes."))return;try{setLyrics(draftLyrics(topic,style,mood,seed));setSeed(x=>x+1);setStatus("Borrador local preparado con estructura de género y versos distintos (plantillas).");setError("");}catch(e){setError(e instanceof Error?e.message:"No se pudo crear.");}}
 async function generate(rewrite:boolean){
  if(busy||!allow)return;
  if(!rewrite&&lyrics.trim()&&!window.confirm("¿Reemplazar el borrador actual?"))return;
  if(rewrite&&!lyrics.trim()){setError("Escribe primero un borrador.");return;}
  setBusy(true);setError("");setStatus("Generando con el modelo local…");
  try{
   const response=await fetch("/api/lyrics",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({topic:topic.trim(),style,mood,model,task:rewrite?"rewrite":"generate",draft:rewrite?lyrics.slice(0,6000):"",bpm:meterBpm,barsPerLine:bars,delivery}),signal:AbortSignal.timeout(125000)});
   const data=await response.json();
   if(!response.ok||typeof data.lyrics!=="string"||!data.lyrics.trim())throw new Error(typeof data.error==="string"?data.error:"No hay respuesta válida del modelo local.");
   setLyrics(data.lyrics.slice(0,12000));setStatus("Texto generado por el modelo local con indicaciones de tempo y métrica. Revísalo y edítalo.");
  }catch(e){setError(e instanceof Error?e.message:"No se pudo conectar al modelo local.");setStatus("");}
  finally{setBusy(false);}
 }
 function save(){try{localStorage.setItem(KEY,lyrics);setStatus("Borrador guardado en este navegador.");setError("");}catch{setError("No se pudo guardar localmente; exporta el texto.");}}
 function download(){const u=URL.createObjectURL(new Blob([lyrics],{type:"text/plain;charset=utf-8"})),a=document.createElement("a");a.href=u;a.download="zk-cancion.txt";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}
 return <section id="studio-ai" className="panel studio-anchor songwriter" aria-label="ZK AI escritor de canciones">
 <div className="panel-heading"><div><p className="eyebrow">SAKURA / ZK AI</p><h2>Asistente de canciones</h2></div><span className="chip">Local · opcional IA</span></div>
 <p>Desarrolla una idea, encuentra rimas y escribe versos y coros. El borrador básico funciona sin modelos ni Internet; la generación libre requiere Ollama instalado en tu PC.</p>
 <div className="creative-assist">
 <label className="control"><span><strong>Idea o tema</strong></span><textarea aria-label="Idea de canción" rows={2} maxLength={1200} value={topic} disabled={busy} placeholder="Ej. salir adelante después de una mala etapa" onChange={e=>setTopic(e.target.value)}/></label>
 <div className="controls-grid"><label className="control"><span><strong>Género</strong></span><select aria-label="Género de canción" value={style} disabled={busy} onChange={e=>setStyle(e.target.value as LyricStyle)}>{LYRIC_STYLES.map(s=><option key={s}>{s}</option>)}</select></label><label className="control"><span><strong>Emoción</strong></span><select aria-label="Emoción de canción" value={mood} disabled={busy} onChange={e=>setMood(e.target.value as LyricMood)}>{LYRIC_MOODS.map(s=><option key={s}>{s}</option>)}</select></label><button className="ghost-button" disabled={busy||!topic.trim()} onClick={draft}>Crear borrador local</button></div>
 <label className="toggle-row"><input type="checkbox" checked={allow} disabled={busy} onChange={e=>setAllow(e.target.checked)}/><span>Usar modelo IA local (solo texto)</span></label>
 {allow&&<div className="ai-model"><p className="quality-note">Requiere iniciar ZK Music con IA local habilitada y tener Ollama activo con el modelo descargado. No se envía audio. No se descargan modelos automáticamente.</p><label className="control"><span><strong>Modelo instalado</strong></span><select aria-label="Modelo IA local" disabled={busy} value={model} onChange={e=>setModel(e.target.value as typeof model)}>{MODELS.map(s=><option key={s}>{s}</option>)}</select></label><div className="editor-actions"><button className="primary-button" disabled={busy||!topic.trim()} onClick={()=>void generate(false)}>Generar letra con IA</button><button className="ghost-button" disabled={busy||!lyrics.trim()} onClick={()=>void generate(true)}>Reescribir letra con IA</button></div></div>}
 </div>
 <div className="songwriter-grid"><label className="control"><span><strong>Letra editable</strong><output>{lyrics.length}/12000</output></span><textarea className="lyrics-pad" aria-label="Letra editable" maxLength={12000} rows={16} disabled={busy} value={lyrics} onChange={e=>setLyrics(e.target.value)} placeholder="[Verso 1]..."/></label>
 <div className="rhyme-panel"><h3>Ideas de rima</h3><input aria-label="Buscar rimas" maxLength={40} value={word} onChange={e=>setWord(e.target.value)} placeholder="corazón"/><div className="rhyme-list">{rhymes.map(r=><button className="ghost-button" key={r} disabled={busy||lyrics.length+r.length+1>12000} onClick={()=>setLyrics(old=>old+(old.endsWith(" ")?"":" ")+r)}>{r}</button>)}</div><small>Rimas aproximadas desde la vocal tónica; consonantes primero y asonantes después (banco local limitado).</small></div></div>
 <details className="creative-assist"><summary>Métrica y flow · {meter.length} líneas</summary><p className="quality-note">Estimación escrita en español. No mide audio, sinalefas ni la interpretación real.</p><div className="controls-grid"><label className="control"><span>BPM · {meterBpm}</span><input aria-label="Tempo de letra" type="range" min={60} max={200} value={meterBpm} onChange={e=>setMeterBpm(Number(e.target.value))}/></label><label className="control"><span>Compases por línea</span><select aria-label="Compases por línea" value={bars} onChange={e=>setBars(Number(e.target.value)===2?2:1)}><option value={1}>1 compás</option><option value={2}>2 compases</option></select></label><label className="control"><span>Interpretación</span><select aria-label="Interpretación de letra" value={delivery} onChange={e=>setDelivery(e.target.value==="rap"?"rap":"melodic")}><option value="melodic">Melódica</option><option value="rap">Rap</option></select></label></div><p>{meter.filter(l=>l.dense).length} líneas de alta densidad estimada.</p><div style={{maxHeight:300,overflow:"auto"}}>{meter.map(l=><div key={l.line} className="quality-note"><strong>{l.section} · línea {l.line}</strong><div>{l.text}</div><small>{l.syllables} sílabas estimadas · {l.poeticSyllables} métricas sin sinalefa · {l.syllablesPerBeat.toFixed(1)} sílabas/pulso · rima: {l.rhyme}{l.dense?" · revisar respiración o ampliar compases":""}</small></div>)}</div></details>
 <div className="editor-actions"><button className="ghost-button" disabled={busy} onClick={save}>Guardar borrador de letra</button><button className="primary-button" disabled={busy||!lyrics.trim()} onClick={download}>Exportar letra TXT</button></div>
 {status&&<p role="status">{status}</p>}{error&&<p role="alert">{error}</p>}
 </section>;
}
