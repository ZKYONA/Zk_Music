const {app,BrowserWindow,Menu,dialog,session}=require("electron");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const fs=require("node:fs");
app.setName("ZK Music PRO");
app.setAppUserModelId("com.zk.music.pro");
const testing=process.env.ZK_DESKTOP_TEST==="1"&&process.argv.includes("--zk-desktop-test");
const profile=testing?process.env.ZK_DESKTOP_TEST_PROFILE:path.join(app.getPath("appData"),"ZK Music PRO");
if(!profile)throw new Error("Missing test profile");
fs.mkdirSync(profile,{recursive:true});app.setPath("userData",profile);
if(testing){app.commandLine.appendSwitch("use-fake-device-for-media-stream");app.commandLine.appendSwitch("use-fake-ui-for-media-stream");}
const port=testing?4184:4183,origin="http://127.0.0.1:"+port;
const localAi=process.argv.includes("--enable-local-ai");
let win,server;
const isStudio=url=>{try{return new URL(url).origin===origin;}catch{return false;}};
function showError(error){const message=error?.code==="EADDRINUSE"?"ZK Music no puede iniciar: otro programa ocupa su puerto interno 4183. Cierra la otra instancia y vuelve a abrir ZK Music.":String(error?.message??error);if(testing)console.error(message);else dialog.showErrorBox("ZK Music PRO",message);app.quit();}
function menu(){
 Menu.setApplicationMenu(Menu.buildFromTemplate([
  {label:"Archivo",submenu:[{label:"Salir",role:"quit"}]},
  {label:"Edición",submenu:[{role:"undo",label:"Deshacer texto"},{role:"redo",label:"Rehacer texto"},{type:"separator"},{role:"cut",label:"Cortar"},{role:"copy",label:"Copiar"},{role:"paste",label:"Pegar"},{role:"selectAll",label:"Seleccionar todo"}]},
  {label:"Vista",submenu:[{role:"resetZoom",label:"Tamaño normal"},{role:"zoomIn",label:"Aumentar"},{role:"zoomOut",label:"Reducir"},{role:"togglefullscreen",label:"Pantalla completa"}]},
  {label:"IA local",submenu:[{label:localAi?"Desactivar IA y reiniciar":"Activar IA Ollama y reiniciar",click:async()=>{const r=await dialog.showMessageBox(win,{type:"warning",buttons:["Cancelar","Reiniciar"],defaultId:0,cancelId:0,message:"Guarda tus proyectos antes de reiniciar.",detail:"La IA de letras y propuestas requiere Ollama instalado y activo. El procesamiento de audio funciona sin Ollama."});if(r.response!==1)return;app.relaunch({args:localAi?[]:["--enable-local-ai"]});app.quit();}}]},
  {label:"Ayuda",submenu:[{label:"Acerca de ZK Music PRO",click:()=>dialog.showMessageBox(win,{type:"info",message:"ZK Music PRO — Desktop Beta 1",detail:"Estudio local para Windows. Guarda tus proyectos y exporta copias .zkmix. Beta sin firma digital; calidad de audio y dispositivos físicos todavía en pruebas."})}]}
 ]));
}
async function start(){
 const {createStudioServer}=await import(pathToFileURL(path.join(__dirname,"scripts","serve-studio.mjs")).href);
 server=await createStudioServer(path.join(__dirname,"dist"),{localAi});
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,"127.0.0.1",()=>{server.removeListener("error",reject);resolve();});});
 server.on("error",showError);
 const ses=session.defaultSession;
 const trusted=(wc,url)=>!!win&&!win.isDestroyed()&&wc===win.webContents&&isStudio(url);
 ses.setPermissionCheckHandler((wc,permission,requestingOrigin,details)=>trusted(wc,requestingOrigin)&&permission==="media"&&details?.mediaType==="audio");
 ses.setPermissionRequestHandler((wc,permission,callback,details)=>callback(trusted(wc,details.requestingUrl??wc?.getURL())&&details.isMainFrame!==false&&permission==="media"&&Array.isArray(details.mediaTypes)&&details.mediaTypes.length>0&&details.mediaTypes.every(t=>t==="audio")));
 ses.webRequest.onBeforeRequest((details,callback)=>{let allowed=isStudio(details.url)||details.url.startsWith("blob:"+origin+"/")||details.url.startsWith("data:");callback({cancel:!allowed});});
 win=new BrowserWindow({title:"ZK Music PRO",width:1440,height:960,minWidth:900,minHeight:640,backgroundColor:"#15131e",show:false,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,webviewTag:false,devTools:testing}});
 win.webContents.setWindowOpenHandler(()=>({action:"deny"}));
 win.webContents.on("will-navigate",(event,url)=>{if(!isStudio(url))event.preventDefault();});
 win.webContents.on("will-redirect",(event,url)=>{if(!isStudio(url))event.preventDefault();});
 win.webContents.on("will-attach-webview",event=>event.preventDefault());
 win.on("closed",()=>{win=null;});
 menu();win.once("ready-to-show",()=>win?.show());await win.loadURL(origin+"/");
}
if(!app.requestSingleInstanceLock()){app.quit();}
else{
 app.on("second-instance",()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
 app.on("window-all-closed",()=>app.quit());
 app.on("before-quit",()=>{server?.closeAllConnections?.();server?.close();});
 app.whenReady().then(start).catch(showError);
}
