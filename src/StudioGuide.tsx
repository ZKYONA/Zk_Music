import type {StudioPage} from "./StudioMenu";
export type StudioMode="guided"|"pro";
const KEY="zk-music:workspace-mode:v1";
export function loadStudioMode():StudioMode{try{return localStorage.getItem(KEY)==="guided"?"guided":"pro";}catch{return "pro";}}
export function saveStudioMode(mode:StudioMode){try{localStorage.setItem(KEY,mode);}catch{}}
interface Props{mode:StudioMode;onMode:(mode:StudioMode)=>void;onNavigate:(page:StudioPage)=>void;onDual:()=>void;locked:boolean;mixOpen:boolean;micReady:boolean;beatName:string;takes:number}
export function StudioGuide({mode,onMode,onNavigate,onDual,locked,mixOpen,micReady,beatName,takes}:Props){
 return <section className="studio-guide" aria-label="Modo de trabajo">
  <header><div><p className="eyebrow">ZK / WORKFLOW</p><h3>Tu forma de producir</h3></div><div className="guide-mode-switch" role="group" aria-label="Modo del estudio"><button type="button" className="ghost-button" aria-pressed={mode==="guided"} onClick={()=>onMode("guided")}>Guiado</button><button type="button" className="ghost-button" aria-pressed={mode==="pro"} onClick={()=>onMode("pro")}>Profesional</button></div></header>
  {mode==="guided"?<>
   <p className="quality-note">Sigue estos pasos o vuelve al modo profesional cuando quieras. No se cambia tu audio ni se inicia una grabación sin que tú lo solicites.</p>
   <div className="guide-steps">
    <article><small>01 / BASE</small><strong>Elige tu sonido</strong><p>{beatName?"Beat cargado en grabación: "+beatName:"Importa un beat para cantar o crea uno en Beat Lab."}</p><div className="editor-actions"><button className="ghost-button" disabled={locked||mixOpen} onClick={()=>onNavigate("record")}>Preparar beat para voz</button><button className="ghost-button" disabled={locked} onClick={()=>onNavigate("beat")}>Crear instrumental</button></div></article>
    <article><small>02 / VOZ</small><strong>Conserva la interpretación</strong><p>{mixOpen?"Cierra el mezclador tras guardar tu trabajo para grabar.":micReady?"Micrófono conectado.":"El micrófono se solicitará al grabar."} Dual PRO conserva voz directa y procesada.</p><button className="primary-button" disabled={locked||mixOpen} onClick={onDual}>Preparar grabación Dual PRO</button></article>
    <article><small>03 / EDICIÓN</small><strong>Perfecciona tu toma</strong><p>{takes?takes+" archivos en la biblioteca. Selecciona la toma que quieras editar.":"Graba una toma para acceder a edición y afinación."}</p><button className="ghost-button" disabled={locked||mixOpen||!takes} onClick={()=>onNavigate("takes")}>Ir a mis grabaciones</button></article>
    <article><small>04 / PRODUCCIÓN</small><strong>Mezcla y exporta</strong><p>Añade una versión de cada voz y su instrumental. Ajusta el balance y preescucha el master.</p><button className="primary-button" disabled={locked} onClick={()=>onNavigate("mix")}>Abrir producción guiada</button></article>
   </div><small>El Beat Lab y el reproductor de grabación son espacios distintos: exporta el instrumental WAV desde el mezclador y cárgalo en grabación si quieres cantar encima.</small>
  </>:<small>Acceso directo a todos los módulos. Cambia a Guiado si quieres una ruta paso a paso.</small>}
 </section>;
}
