import {useEffect,useState} from "react";
interface InstallPrompt extends Event{prompt():Promise<void>;userChoice:Promise<{outcome:"accepted"|"dismissed"}>}
export function InstallStudio(){
 const [prompt,setPrompt]=useState<InstallPrompt|null>(null),[online,setOnline]=useState(navigator.onLine),[cached,setCached]=useState(false),[installed,setInstalled]=useState(()=>matchMedia("(display-mode: standalone)").matches||Boolean((navigator as Navigator & {standalone?:boolean}).standalone)),[waiting,setWaiting]=useState(false),[message,setMessage]=useState(""),[expanded,setExpanded]=useState(false);
 useEffect(()=>{
  let alive=true;let registration:ServiceWorkerRegistration|undefined;let worker:ServiceWorker|null=null;
  const capture=(event:Event)=>{event.preventDefault();setPrompt(event as InstallPrompt);};
  const network=()=>setOnline(navigator.onLine);
  const done=()=>{setInstalled(true);setPrompt(null);setMessage("Estudio instalado.");};
  // Inspect actual cached shell plus active control. Retry while installation is pending:
  // controllerchange and ready may arrive in a different order on different engines.
  let checking=false;
  const controller=async()=>{
   if(!alive||checking)return;checking=true;
   try{
    const sw=navigator.serviceWorker.controller;
    if(!sw||!("caches" in window)){if(alive)setCached(false);return;}
    const scope=registration?.scope??new URL(import.meta.env.BASE_URL,location.href).href;
    const names=(await caches.keys()).filter(k=>k.startsWith("zk-studio:"+scope+":"));
    let ready=false;
    for(const name of names){
     const cache=await caches.open(name);
     const shell=await cache.match(new URL("index.html",scope).href,{ignoreVary:true});
     if(!shell)continue;
     const html=await shell.text(),modulePath=html.match(/<script[^>]+src="([^"]+)"/)?.[1];
     if(modulePath&&await cache.match(new URL(modulePath,scope).href,{ignoreVary:true})){ready=true;break;}
    }
    if(alive)setCached(ready);
   }catch{if(alive)setCached(false);}
   finally{checking=false;}
  };
  function checkWaiting(){if(alive)setWaiting(!!registration?.waiting);}
  function checkWorker(){checkWaiting();worker?.removeEventListener("statechange",checkWaiting);worker=registration?.installing??null;worker?.addEventListener("statechange",checkWaiting);}
  window.addEventListener("beforeinstallprompt",capture);window.addEventListener("appinstalled",done);window.addEventListener("online",network);window.addEventListener("offline",network);
  let timer:ReturnType<typeof setInterval>|undefined;
  if("serviceWorker" in navigator){
   navigator.serviceWorker.addEventListener("controllerchange",controller);
   void controller();timer=setInterval(()=>{void controller();checkWaiting();},1000);
   void navigator.serviceWorker.ready.then(r=>{if(!alive)return;registration=r;r.addEventListener("updatefound",checkWorker);checkWorker();void controller();}).catch(()=>{});
  }
  return ()=>{alive=false;if(timer!==undefined)clearInterval(timer);window.removeEventListener("beforeinstallprompt",capture);window.removeEventListener("appinstalled",done);window.removeEventListener("online",network);window.removeEventListener("offline",network);if("serviceWorker" in navigator)navigator.serviceWorker.removeEventListener("controllerchange",controller);registration?.removeEventListener("updatefound",checkWorker);worker?.removeEventListener("statechange",checkWaiting);};
 },[]);
 async function install(){
  if(!prompt){setExpanded(true);return;}
  const event=prompt;setPrompt(null);
  try{await event.prompt();const choice=await event.userChoice;setMessage(choice.outcome==="accepted"?"Instalación aceptada por el navegador.":"Instalación cancelada.");}
  catch{setMessage("Usa el menú del navegador para instalar el estudio.");setExpanded(true);}
 }
 return <section className="install-studio" aria-label="Instalación y conexión">
  <strong>ZK Studio · Aplicación web</strong>
  <p role="status" aria-label="Estado sin conexión">{cached?"Recursos sin conexión preparados":"Caché aún no confirmada"} · {online?"Con conexión":"Sin conexión"}</p>
  {!installed&&<button className="ghost-button" onClick={()=>void install()}>Instalar estudio</button>}
  {installed&&<small>Modo aplicación instalado.</small>}
  <button className="ghost-button" aria-expanded={expanded} onClick={()=>setExpanded(x=>!x)}>{expanded?"Ocultar ayuda":"Ayuda de instalación"}</button>
  {expanded&&<p>En Chrome o Edge, usa el menú para instalar la aplicación; en Android, busca Añadir a pantalla de inicio. En Safari de iPhone, Compartir → Añadir a inicio. Requiere HTTPS o localhost y un navegador compatible. No es un instalador nativo.</p>}
  {waiting&&<p role="status">Hay una actualización preparada. Guarda tus proyectos y cierra todas las ventanas de ZK Music antes de volver a abrirlo.</p>}
  {message&&<small role="status">{message}</small>}
 </section>;
}
