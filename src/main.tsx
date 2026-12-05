import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import {StudioErrorBoundary} from "./StudioErrorBoundary";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <StudioErrorBoundary><App /></StudioErrorBoundary>
  </StrictMode>,
);

// Production assets only. Microphone audio and IndexedDB projects are never cached by the service worker.
if(import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext){
  const register=()=>{void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(error=>console.warn('Modo sin conexión no disponible:',error));};
  if(document.readyState==='complete')register();else window.addEventListener('load',register,{once:true});
}
