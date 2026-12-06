import {_electron as electron} from "playwright";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {resolve,join} from "node:path";
const profile=await mkdtemp(join(tmpdir(),"zk-desktop-"));
let app;
try{
 app=await electron.launch({executablePath:resolve("desktop-windows/ZK Music PRO.exe"),args:["--zk-desktop-test"],env:{...process.env,ZK_DESKTOP_TEST:"1",ZK_DESKTOP_TEST_PROFILE:profile},timeout:60000});
 const page=await app.firstWindow({timeout:60000});await page.waitForLoadState("domcontentloaded");
 await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).waitFor({timeout:60000});
 const state=await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows()[0],p=w.webContents.getLastWebPreferences();return {sandbox:p.sandbox,nodeIntegration:p.nodeIntegration,contextIsolation:p.contextIsolation};});
 assert.equal(state.sandbox,true);assert.equal(state.nodeIntegration,false);assert.equal(state.contextIsolation,true);
 assert.equal(await page.evaluate(()=>typeof window.require),"undefined");
 const audio=await page.evaluate(async()=>{const stream=await navigator.mediaDevices.getUserMedia({audio:true});const count=stream.getAudioTracks().length;stream.getTracks().forEach(t=>t.stop());return count;});assert.equal(audio,1);
 await page.getByRole("combobox",{name:"Género de grabación automática",exact:true}).selectOption("reggaeton");
 await page.getByRole("button",{name:"Grabar y crear canción",exact:true}).click();
 const stop=page.getByRole("button",{name:"Detener y crear canción",exact:true});await stop.waitFor({timeout:60000});await page.waitForTimeout(1500);await stop.click();
 const status=page.getByRole("region",{name:"Resultado de producción automática"}).getByRole("status");
 await status.filter({hasText:"Canción producida y proyecto guardado"}).waitFor({timeout:120000});
 await page.locator(".mix-studio .editor-preview audio").waitFor({timeout:30000});
 assert.equal(await page.getByRole("textbox",{name:"Nombre pista 1",exact:true}).inputValue(),"Voz · afinada y limpia");
 assert.equal(await page.getByRole("textbox",{name:"Nombre pista 2",exact:true}).inputValue(),"Instrumental · reggaeton");
 await page.screenshot({path:"desktop-preview.png",fullPage:false});
 console.log("Desktop EXE: isolated renderer, microphone, automatic beat, master preview and project save OK.");
}finally{if(app)await app.close();await rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:300});}
