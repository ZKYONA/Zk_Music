import {FLAT_AUTOMATION,insertAutomationPoint,type GainPoint} from "./audio/zk-next/automation";
export function TrackAutomation({index,points,disabled,onChange}:{index:number;points?:GainPoint[];disabled:boolean;onChange:(p:GainPoint[]|undefined)=>void}){
 const curve=points??FLAT_AUTOMATION;
 function update(i:number,patch:Partial<GainPoint>){onChange(curve.map((p,j)=>i===j?{...p,...patch}:p));}
 return <details className="track-eq track-automation"><summary>Automatización de pista {index}</summary>
  <label className="toggle-row"><input type="checkbox" aria-label={`Activar automatización pista ${index}`} checked={!!points} disabled={disabled} onChange={e=>onChange(e.target.checked?FLAT_AUTOMATION.map(p=>({...p})):undefined)}/><span>Curva de volumen del clip</span></label>
  {points&&<>
   <svg className="automation-curve" viewBox="0 0 320 100" preserveAspectRatio="none" role="img" aria-label="Curva de volumen de 0 a 150 por ciento">
    {[0,1/3,2/3,1].map(y=><line key={y} x1="0" y1={5+y*90} x2="320" y2={5+y*90} stroke="currentColor" opacity=".16"/>)}
    <polyline fill="none" stroke="#62d6bc" strokeWidth="2" points={curve.map(p=>`${4+p.position*312},${95-p.gain/1.5*90}`).join(" ")}/>
    {curve.map((p,i)=><circle key={i} cx={4+p.position*312} cy={95-p.gain/1.5*90} r="3" fill="#62d6bc"/>)}
   </svg>
   <div className="automation-points">{curve.map((p,i)=><div key={i} className="automation-point">
    <label><small>Posición (%)</small><input aria-label={`Posición punto ${i+1} pista ${index}`} type="number" min={0} max={100} step={.01} value={Math.round(p.position*10000)/100} disabled={disabled||i===0||i===curve.length-1} onChange={e=>{const x=Number(e.target.value)/100;if(Number.isFinite(x)&&x>curve[i-1].position&&x<curve[i+1].position)update(i,{position:x});}}/></label>
    <label><small>Volumen (%)</small><input aria-label={`Volumen punto ${i+1} pista ${index}`} type="number" min={0} max={150} step={1} value={Math.round(p.gain*1000)/10} disabled={disabled} onChange={e=>update(i,{gain:Math.min(1.5,Math.max(0,Number(e.target.value)/100||0))})}/></label>
    <button className="ghost-button" aria-label={`Quitar punto ${i+1} pista ${index}`} disabled={disabled||i===0||i===curve.length-1} onClick={()=>onChange(curve.filter((_,j)=>i!==j))}>×</button>
   </div>)}</div>
   <div className="editor-actions"><button className="ghost-button" disabled={disabled||curve.length>=32} onClick={()=>onChange(insertAutomationPoint(curve))}>Añadir punto pista {index}</button><button className="ghost-button" disabled={disabled} onClick={()=>onChange(FLAT_AUTOMATION.map(p=>({...p})))}>Restablecer curva</button></div>
  </>}
  <small>La curva sigue la duración del clip. Se aplica después del compresor, antes del fader, no al stem. Los puntos extremos son fijos en el tiempo; detén el transporte para editar.</small>
 </details>;
}
