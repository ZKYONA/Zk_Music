import {useMemo,useRef,useState} from "react";
import {EQ_BANDS,EQ_LABELS,bandHz,bandQ,eqCoefficients,eqResponseDb,type EqBand,type TrackEq} from "./audio/zk-next/trackEq";
const X=40,W=432,Y=8,H=168,SR=48000;
const x=(hz:number)=>X+Math.log(hz/20)/Math.log(1000)*W;
const y=(db:number)=>Y+(18-Math.max(-24,Math.min(18,db)))/42*H;
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
const colors={low:"#78c6b4",mid:"#bb99ed",high:"#e9b27e"};
export function ParametricEq({eq,index,disabled,onChange}:{eq:TrackEq;index:number;disabled:boolean;onChange:(next:TrackEq)=>void}){
 const [draft,setDraft]=useState<TrackEq|null>(null);
 const drag=useRef<{band:EqBand;next:TrackEq;pointer:number}|null>(null);
 const current=draft??eq;
 const path=useMemo(()=>{const filters=eqCoefficients(current,SR);return Array.from({length:161},(_,i)=>{const hz=20*1000**(i/160);return (i===0?"M":"L")+x(hz).toFixed(2)+" "+y(eqResponseDb(filters,hz,SR)).toFixed(2);}).join(" ");},[current]);
 function edit(b:EqBand,hz:number,db:number){return {...eq,[b]:Math.round(clamp(db,-12,12)*2)/2,[`${b}Hz`]:Math.round(clamp(hz,20,20000))};}
 return <section className="parametric-eq" aria-label={`EQ paramétrico pista ${index}`}>
  <div className="eq-graph"><svg viewBox="0 0 480 198" role="img" aria-label={`Curva de respuesta EQ pista ${index}`}
   onPointerMove={e=>{const d=drag.current;if(!d||d.pointer!==e.pointerId||disabled)return;const r=e.currentTarget.getBoundingClientRect(),px=(e.clientX-r.left)/r.width*480,py=(e.clientY-r.top)/r.height*198;d.next=edit(d.band,20*1000**clamp((px-X)/W,0,1),18-(py-Y)/H*42);setDraft(d.next);}}
   onPointerUp={e=>{const d=drag.current;if(!d||d.pointer!==e.pointerId)return;drag.current=null;setDraft(null);if(!disabled)onChange(d.next);}}
   onPointerCancel={()=>{drag.current=null;setDraft(null);}} onLostPointerCapture={()=>{drag.current=null;setDraft(null);}}>
   {[18,12,6,0,-6,-12,-18,-24].map(db=><g key={db}><line x1={X} x2={X+W} y1={y(db)} y2={y(db)} stroke="currentColor" opacity={db===0?.45:.13}/><text x="2" y={y(db)+3} fill="currentColor" fontSize="10">{db}</text></g>)}
   {[20,50,100,200,500,1000,2000,5000,10000,20000].map(hz=><g key={hz}><line x1={x(hz)} x2={x(hz)} y1={Y} y2={Y+H} stroke="currentColor" opacity=".12"/>{[20,100,1000,10000,20000].includes(hz)&&<text x={x(hz)} y="191" fontSize="10" textAnchor={hz===20?"start":hz===20000?"end":"middle"} fill="currentColor">{hz>=1000?hz/1000+"k":hz}</text>}</g>)}
   <path d={path} stroke="#d4b5ff" strokeWidth="2" fill="none"/>
   {EQ_BANDS.map((b,i)=><g key={b}><circle cx={x(bandHz(current,b))} cy={y(current[b])} r="11" fill={colors[b]} stroke="#2a2135" strokeWidth="2" style={{cursor:disabled?"default":"grab"}} onPointerDown={e=>{if(disabled)return;e.preventDefault();e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);drag.current={band:b,next:eq,pointer:e.pointerId};setDraft(eq);}}/><text x={x(bandHz(current,b))} y={y(current[b])+3.5} fill="#22192d" fontWeight="bold" textAnchor="middle" fontSize="10" pointerEvents="none">{i+1}</text></g>)}
  </svg></div>
  <div className="eq-band-controls">{EQ_BANDS.map((b,i)=><div key={b} className="eq-band"><strong style={{color:colors[b]}}>{i+1} · {EQ_LABELS[b]}</strong><label className="control"><span>Frecuencia <output>{bandHz(eq,b)} Hz</output></span><input type="range" aria-label={`Frecuencia ${EQ_LABELS[b]} pista ${index}`} min={0} max={1000} step={1} value={Math.log(bandHz(eq,b)/20)/Math.log(1000)*1000} disabled={disabled} onChange={e=>onChange({...eq,[`${b}Hz`]:Math.round(20*1000**(+e.target.value/1000))})}/></label><label className="control"><span>Q <output>{bandQ(eq,b).toFixed(1)}</output></span><input type="range" aria-label={`Q ${EQ_LABELS[b]} pista ${index}`} min={.2} max={12} step={.1} value={bandQ(eq,b)} disabled={disabled} onChange={e=>onChange({...eq,[`${b}Q`]:+e.target.value})}/></label></div>)}</div>
  <small>Arrastra los puntos para modificar frecuencia y ganancia, o usa los controles. Q alto = banda estrecha. Curva calculada con los coeficientes reales a 48 kHz; no es un espectro de entrada.</small>
 </section>;
}
