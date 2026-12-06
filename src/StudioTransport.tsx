import {MixAnalyzer} from "./MixAnalyzer";
import type {MixAnalysis} from "./audio/zk-next/mixAnalysis";
import type {GroupMixer} from "./audio/zk-next/groupMixer";
import {musicalPosition} from "./audio/zk-next/timelineGrid";
import {useEffect,useRef,useState} from "react";
import type {StudioTrack} from "./audio/zk-next/mixClient";
import {MixTransport} from "./audio/zk-next/transport";
interface Props{groups:GroupMixer;tempo:number;tracks:StudioTrack[];duration:number;disabled:boolean;onTime:(seconds:number)=>void;onPlaying:(playing:boolean)=>void;onMeters:(meters:Record<string,number>)=>void}
function timeLabel(s:number){const m=Math.floor(s/60);return `${m}:${(s-m*60).toFixed(2).padStart(5,"0")}`;}
export function StudioTransport({groups,tempo,tracks,duration,disabled,onTime,onPlaying,onMeters}:Props){
  const player=useRef<MixTransport|null>(null);
  if(!player.current)player.current=new MixTransport();
  const [position,setPosition]=useState(0),[playing,setPlaying]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState("");
  const request=useRef(0);
  const [analysis,setAnalysis]=useState<MixAnalysis|null>(null);
  const [showAnalyzer,setShowAnalyzer]=useState(true);
  const analyzerEnabled=useRef(true);analyzerEnabled.current=showAnalyzer;
  const layout=tracks.map(t=>`${t.id}:${t.offset}:${t.duration}:${t.trimStart??0}:${t.trimEnd??t.duration}:${t.fadeIn??0}:${t.fadeOut??0}:${JSON.stringify(t.eq??null)}:${JSON.stringify(t.compressor??null)}:${JSON.stringify(t.fx??null)}:${JSON.stringify(t.automation??null)}`).join("|");
  function publish(value:number){setPosition(value);onTime(value);}
  function state(value:boolean){setPlaying(value);onPlaying(value);if(!value){onMeters({});setAnalysis(null);}}
  function pause(){request.current++;player.current!.pause();setLoading(false);publish(player.current!.time);state(false);}
  function stop(){request.current++;player.current!.stop();setLoading(false);publish(0);state(false);}
  async function start(from=position){
    const id=++request.current;setLoading(true);setError("");
    try{const ok=await player.current!.play(tracks,from,groups);if(id===request.current&&ok)state(true);}
    catch(e){if(id===request.current){setError(e instanceof Error?e.message:"No se pudo reproducir.");state(false);}}
    finally{if(id===request.current)setLoading(false);}
  }
  function seek(s:number){const resume=playing;pause();player.current!.seek(s);publish(s);if(resume)void start(s);}
  useEffect(()=>{player.current!.update(tracks,groups);},[tracks,groups]);
  useEffect(()=>{stop();},[layout]);
  useEffect(()=>{if(disabled)pause();},[disabled]);
  useEffect(()=>{
    if(!playing)return;
    let frame=0,lastMeter=-Infinity;
    const tick=(now:number)=>{const t=player.current!.time;publish(t);if(now-lastMeter>=100){lastMeter=now;onMeters(player.current!.readMeters());if(analyzerEnabled.current)setAnalysis(player.current!.readAnalysis());}if(t>=player.current!.endTime-.001){stop();return;}frame=requestAnimationFrame(tick);};
    frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
  },[playing,duration]);
  useEffect(()=>()=>{request.current++;player.current?.dispose();},[]);
  return <div className="studio-transport" aria-label="Transporte multipista">
    <div className="studio-transport-row">
      <button className="primary-button" disabled={disabled||loading||!tracks.length} onClick={()=>playing?pause():void start()}>{loading?"Preparando audio…":playing?"Pausar pistas":"Reproducir pistas"}</button>
      <button className="ghost-button" disabled={!tracks.length} onClick={stop}>Detener pistas</button>
      <output className="transport-clock" aria-label="Posición del transporte">{timeLabel(position)} / {timeLabel(duration)} · {musicalPosition(position,tempo)}</output>
    </div>
    <input aria-label="Posición de reproducción" type="range" min={0} max={Math.max(.01,duration)} step={.01} value={Math.min(position,duration)} disabled={disabled||loading||!tracks.length} onChange={e=>seek(+e.target.value)}/>
    <small>Escucha en tiempo real antes del master; la exportación usa el render offline.</small>
    <label className="toggle-row"><input type="checkbox" checked={showAnalyzer} onChange={e=>{setShowAnalyzer(e.target.checked);if(!e.target.checked)setAnalysis(null);}}/>Mostrar analizador PRO</label>
    {showAnalyzer&&<MixAnalyzer analysis={analysis}/>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}
