import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Production assets only. Microphone audio and IndexedDB projects are never cached by the service worker.
if(import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext){
  window.addEventListener('load',()=>{void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(error=>console.warn('Modo sin conexión no disponible:',error));});
}
