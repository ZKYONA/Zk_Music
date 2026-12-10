import {BAND_COUNT,type MixAnalysis} from "./audio/zk-next/mixAnalysis";
const fraction=(db:number)=>Math.max(0,Math.min(1,(db+90)/90));
const format=(db:number|undefined)=>db===undefined||db<=-90?"−∞":db.toFixed(1);
export function MixAnalyzer({analysis}:{analysis:MixAnalysis|null}){
 const bands=analysis?.bands??Array(BAND_COUNT).fill(-90),maxHz=analysis?.maxHz??20000;
 const correlation=analysis?.correlation??null;
 return <section className="mix-analyzer" aria-label="Analizador de mezcla PRO">
  <header><div><p className="eyebrow">ZK ANALYSIS / LIVE</p><h3>Espectro y estéreo</h3></div><small>{analysis?"Midiendo señal":"En espera de reproducción"}</small></header>
  <div className="analysis-spectrum" role="img" aria-label="Espectro de frecuencia de la mezcla"><svg viewBox="0 0 480 150" preserveAspectRatio="none" aria-hidden="true">
   {[0,-30,-60,-90].map(db=><g key={db}><line x1="32" x2="478" y1={8-db*1.3} y2={8-db*1.3} stroke="currentColor" opacity=".18"/><text x="1" y={11-db*1.3} fill="currentColor" fontSize="10">{db}</text></g>)}
   {bands.map((db,i)=><rect key={i} x={33+i*444/BAND_COUNT} y={125-117*fraction(db)} width={Math.max(1,444/BAND_COUNT-2)} height={117*fraction(db)} rx="1.5" fill={i<9?"#70c6b3":i<21?"#b69be8":"#d9a274"}/>)}
   {[20,100,1000,10000,maxHz].map((hz,i)=><text key={i} x={33+Math.log(hz/20)/Math.log(maxHz/20)*444} y="144" fontSize="10" textAnchor={i===0?"start":i===4?"end":"middle"} fill="currentColor">{hz>=1000?Math.round(hz/1000)+"k":hz} {i===4?"Hz":""}</text>)}
  </svg></div>
  <div className="analysis-stereo">{(["L","R"] as const).map((ch,i)=><div key={ch} className="analysis-channel"><strong>{ch}</strong><div className="analysis-level" aria-hidden="true"><i style={{width:fraction(analysis?.peak[i]??-90)*100+"%"}} className={(analysis?.peak[i]??-90)>=0?"over":""}/></div><output aria-label={`Pico master ${ch}`}>{format(analysis?.peak[i])} dBFS</output><small>RMS {format(analysis?.rms[i])}</small></div>)}</div>
  <div className="analysis-correlation"><span>Correlación estéreo</span><output aria-label="Correlación estéreo">{correlation===null?"—":correlation.toFixed(2)}</output><div className="correlation-track" aria-hidden="true">{correlation!==null&&<i style={{left:(correlation+1)*50+"%"}}/>}</div><div className="correlation-labels"><small>−1 · oposición</small><small>0</small><small>+1 · similar</small></div></div>
  {analysis&&Math.max(...analysis.peak)>=0&&<p className="quality-note">Picos sobre 0 dBFS antes de la protección de escucha. Reduce niveles.</p>}
  <small>32 bandas logarítmicas; pico de muestra, RMS y correlación del bloque estéreo. Señal de escucha antes de su compresor de protección, no salida master exportada ni LUFS certificado.</small>
 </section>;
}
