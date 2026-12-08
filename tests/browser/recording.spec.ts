import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

for (const mode of ["mix", "vocal", "dry"] as const) {
  test(`records and exports ${mode} as a valid 24-bit WAV`, async ({page}) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/");
    await page.getByRole("combobox", {name:"Modo de captura",exact:true}).selectOption(mode);
    await page.getByRole("button", {name: "Grabar", exact: true}).click();
    await expect(page.getByRole("button", {name: "Detener", exact: true})).toBeEnabled();
    await page.waitForTimeout(1200);
    await page.getByRole("button", {name: "Detener", exact: true}).click();
    await expect(page.getByText("Toma WAV de 24 bits guardada localmente.")).toBeVisible();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", {name: "WAV", exact: true}).click();
    const download = await downloadPromise;
    const path = await download.path();
    expect(path).not.toBeNull();
    const wav = await readFile(path!);
    expect(wav.toString("ascii",0,4)).toBe("RIFF");
    expect(wav.toString("ascii",8,12)).toBe("WAVE");
    expect(wav.readUInt16LE(22)).toBe(mode==="dry"?1:2);
    expect(wav.readUInt16LE(34)).toBe(24);
    expect(wav.readUInt32LE(40)).toBeGreaterThan(5000);
    expect(wav.subarray(44).some(byte => byte!==0)).toBe(true);
    await page.reload();
    await expect(page.getByRole("button",{name:"WAV",exact:true})).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("invalid saved preferences do not break the studio", async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem("zk-music:studio-preferences:v1",JSON.stringify({profile:"invalid",enhancement:"invalid",fx:{highPass:"bad"},monitor:true})));
  await page.goto("/");
  await expect(page.getByRole("button",{name:"Grabar",exact:true})).toBeEnabled();
  await expect(page.getByRole("heading",{name:/ZK Music PRO/})).toBeVisible();
});

test("edits a recording and preserves the original",async({page})=>{
 await page.goto("/");
 await page.getByRole("combobox",{name:"Modo de captura",exact:true}).selectOption("dry");
 await page.getByRole("button",{name:"Grabar",exact:true}).click();
 await expect(page.getByRole("button",{name:"Detener",exact:true})).toBeEnabled();
 await page.waitForTimeout(1000);
 await page.getByRole("button",{name:"Detener",exact:true}).click();
 await expect(page.getByText("Toma WAV de 24 bits guardada localmente.")).toBeVisible();
 await page.getByRole("button",{name:"Editar",exact:true}).click();
 await page.getByRole("checkbox",{name:/Reducción espectral de ruido/}).check();
 await page.getByRole("checkbox",{name:/Armonía y doblaje experimental/}).check();
 await page.getByRole("combobox",{name:"Intervalo de armonía",exact:true}).selectOption("12");
 await page.getByRole("button",{name:"Guardar copia WAV",exact:true}).click();
 await expect(page.getByText("Copia editada guardada localmente.")).toBeVisible();
 await expect(page.getByRole("button",{name:"WAV",exact:true})).toHaveCount(2);
 await page.reload();
 await expect(page.getByRole("button",{name:"WAV",exact:true})).toHaveCount(2);
});

test("renders two imported tracks into a persisted WAV mix",async({page})=>{
 await page.goto("/");
 await page.getByRole("button",{name:"Abrir mezclador multipista"}).click();
 const frames=24000,b=Buffer.alloc(44+frames*2);
 b.write("RIFF");b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(48000,24);b.writeUInt32LE(96000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(frames*2,40);
 for(let i=0;i<frames;i++)b.writeInt16LE(Math.round(5000*Math.sin(2*Math.PI*220*i/48000)),44+i*2);
 await page.getByLabel("Importar pistas",{exact:true}).setInputFiles([{name:"voz.wav",mimeType:"audio/wav",buffer:b},{name:"beat.wav",mimeType:"audio/wav",buffer:b}]);
 await expect(page.getByText("1. voz.wav",{exact:true})).toBeVisible();
 await expect(page.getByText("2. beat.wav",{exact:true})).toBeVisible();
 await page.getByRole("spinbutton",{name:"Recorte inicial pista 1",exact:true}).fill("0.1");
 await page.getByRole("spinbutton",{name:"Fundido entrada pista 1",exact:true}).fill("0.05");
 await page.getByText("Ecualizador de pista 1",{exact:true}).click();
 await page.getByRole("spinbutton",{name:"Graves pista 1",exact:true}).fill("-3");
 await page.getByRole("combobox",{name:"Pasa-altos pista 1",exact:true}).selectOption("80");
 await page.getByText("Compresor de pista 1",{exact:true}).click();
 await page.getByRole("checkbox",{name:"Activar compresor pista 1",exact:true}).check();
 await page.getByRole("spinbutton",{name:"Umbral compresor pista 1",exact:true}).fill("-24");
 await page.getByText("Automatización de pista 1",{exact:true}).click();
 await page.getByRole("checkbox",{name:"Activar automatización pista 1",exact:true}).check();
 await page.getByRole("button",{name:"Añadir punto pista 1",exact:true}).click();
 await page.getByRole("spinbutton",{name:"Volumen punto 2 pista 1",exact:true}).fill("50");
 await page.getByRole("slider",{name:"Mover pista 2",exact:true}).focus();
 await page.keyboard.press("ArrowRight");
 await expect(page.getByRole("slider",{name:"Mover pista 2",exact:true})).toHaveAttribute("aria-valuenow","0.1");
 await page.getByRole("button",{name:"Deshacer",exact:true}).click();
 await expect(page.getByRole("slider",{name:"Mover pista 2",exact:true})).toHaveAttribute("aria-valuenow","0");
 await page.getByRole("button",{name:"Rehacer",exact:true}).click();
 await expect(page.getByRole("slider",{name:"Mover pista 2",exact:true})).toHaveAttribute("aria-valuenow","0.1");
 await page.getByRole("button",{name:"Reproducir pistas",exact:true}).click();
 await expect(page.getByRole("button",{name:"Pausar pistas",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Detener pistas",exact:true}).click();
 await expect(page.getByRole("button",{name:"Reproducir pistas",exact:true})).toBeEnabled();
 const stemPromise=page.waitForEvent("download");
 await page.getByRole("button",{name:"Exportar stem pista 2",exact:true}).click();
 const stem=await readFile((await (await stemPromise).path())!);
 expect(stem.readUInt16LE(22)).toBe(1);expect(stem.readUInt16LE(34)).toBe(24);
 expect(stem.readUInt32LE(40)).toBeGreaterThanOrEqual(28800*3);
 expect(stem.subarray(44,44+4800*3).every(v=>v===0)).toBe(true);
 expect(stem.subarray(44+4800*3).some(v=>v!==0)).toBe(true);
 await page.getByRole("button",{name:"Silenciar pista 2",exact:true}).click();
 await page.getByRole("button",{name:"Guardar mezcla WAV",exact:true}).click();
 await expect(page.getByText("Mezcla guardada localmente.",{exact:true})).toBeVisible();
 const mixDownload=page.waitForEvent("download");await page.getByRole("button",{name:"WAV",exact:true}).click();
 const silentTailMix=await readFile((await (await mixDownload).path())!);
 expect(silentTailMix.readUInt32LE(40)/6).toBe(stem.readUInt32LE(40)/3);
 expect(silentTailMix.subarray(44+24000*6).every(v=>v===0)).toBe(true);
 await page.getByRole("button",{name:"Silenciar pista 2",exact:true}).click();
 await page.getByRole("combobox",{name:"Preset de masterización",exact:true}).selectOption("balanced");
 await page.getByLabel("Nombre del proyecto",{exact:true}).fill("Proyecto prueba");
 await page.getByRole("button",{name:"Guardar proyecto",exact:true}).click();
 await expect(page.getByText("Proyecto guardado localmente.",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Guardar mezcla WAV",exact:true}).click();
 await expect(page.getByText("Mezcla guardada localmente.",{exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"WAV",exact:true})).toHaveCount(2);
 await page.reload();await expect(page.getByRole("button",{name:"WAV",exact:true})).toHaveCount(2);
 await page.getByRole("button",{name:"Abrir mezclador multipista"}).click();
 await page.getByRole("button",{name:"Cargar proyecto",exact:true}).click();
 await expect(page.getByText("Proyecto restaurado.",{exact:true})).toBeVisible();
 await expect(page.getByLabel("Nombre del proyecto",{exact:true})).toHaveValue("Proyecto prueba");
 await expect(page.getByRole("spinbutton",{name:"Recorte inicial pista 1",exact:true})).toHaveValue("0.1");
 await expect(page.getByRole("spinbutton",{name:"Fundido entrada pista 1",exact:true})).toHaveValue("0.05");
 await page.getByText("Ecualizador de pista 1",{exact:true}).click();
 await expect(page.getByRole("spinbutton",{name:"Graves pista 1",exact:true})).toHaveValue("-3");
 await expect(page.getByRole("combobox",{name:"Pasa-altos pista 1",exact:true})).toHaveValue("80");
 await page.getByText("Compresor de pista 1",{exact:true}).click();
 await expect(page.getByRole("spinbutton",{name:"Umbral compresor pista 1",exact:true})).toHaveValue("-24");
 await page.getByText("Automatización de pista 1",{exact:true}).click();
 await expect(page.getByRole("spinbutton",{name:"Volumen punto 2 pista 1",exact:true})).toHaveValue("50");
 await expect(page.getByRole("combobox",{name:"Preset de masterización",exact:true})).toHaveValue("balanced");
 await expect(page.getByText("2. beat.wav",{exact:true})).toBeVisible();
 await expect(page.getByRole("slider",{name:"Mover pista 2",exact:true})).toHaveAttribute("aria-valuenow","0.1");
 const downloadEvent=page.waitForEvent("download");
 await page.getByRole("button",{name:"Exportar proyecto .zkmix",exact:true}).click();
 const backup=await downloadEvent, backupPath=await backup.path();
 expect(backup.suggestedFilename()).toMatch(/\.zkmix$/);
 await page.getByRole("button",{name:"Nuevo proyecto",exact:true}).click();
 await page.getByLabel("Importar proyecto ZK",{exact:true}).setInputFiles({name:"backup.zkmix",mimeType:"application/octet-stream",buffer:await readFile(backupPath!)});
 await expect(page.getByText("Proyecto importado. Guárdalo para conservarlo localmente.")).toBeVisible();
 await page.getByLabel("Nombre del proyecto",{exact:true}).fill("Segundo proyecto");
 await page.getByRole("button",{name:"Guardar proyecto",exact:true}).click();
 await expect(page.getByRole("combobox",{name:"Proyectos guardados",exact:true}).locator("option")).toHaveCount(3);
});

test("microphone can be explicitly released and reopened",async({page})=>{
 await page.goto("/");
 await page.getByRole("button",{name:"Activar mic",exact:true}).click();
 await expect(page.getByRole("button",{name:"Desactivar mic",exact:true})).toBeEnabled();
 await page.getByRole("button",{name:"Desactivar mic",exact:true}).click();
 await expect(page.getByText("Micrófono desconectado.",{exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"Activar mic",exact:true})).toBeEnabled();
 await page.getByRole("button",{name:"Activar mic",exact:true}).click();
 await expect(page.getByRole("button",{name:"Desactivar mic",exact:true})).toBeEnabled();
});

test("creates a synthesized beat in the mixer and undoes the addition",async({page})=>{
 await page.goto("/");
 await page.getByRole("button",{name:"Abrir mezclador multipista"}).click();
 await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Compases del beat",exact:true}).selectOption("1");
 await page.getByRole("button",{name:"Kick paso 2",exact:true}).click();
 await expect(page.getByRole("button",{name:"Kick paso 2",exact:true})).toHaveAttribute("aria-pressed","true");
 await page.getByRole("checkbox",{name:/Piano roll polifónico/}).check();
 await page.getByRole("button",{name:"C4 paso 1",exact:true}).click();
 await page.getByRole("button",{name:"E4 paso 1",exact:true}).click();
 await expect(page.getByRole("button",{name:"E4 paso 1",exact:true})).toHaveAttribute("aria-pressed","true");
 const midiEvent=page.waitForEvent("download");await page.getByRole("button",{name:"Exportar MIDI",exact:true}).click();
 const midi=await readFile((await (await midiEvent).path())!);expect(midi.toString("ascii",0,4)).toBe("MThd");expect(midi.readUInt16BE(8)).toBe(1);expect(midi.readUInt16BE(10)).toBe(3);
 const patternEvent=page.waitForEvent("download");
 await page.getByRole("button",{name:"Exportar patrón .zkbeat",exact:true}).click();
 const patternDownload=await patternEvent;
 await page.getByRole("button",{name:"Limpiar melodía",exact:true}).click();
 await expect(page.getByRole("button",{name:"E4 paso 1",exact:true})).toHaveAttribute("aria-pressed","false");
 await page.getByLabel("Importar patrón ZK",{exact:true}).setInputFiles({name:"test.zkbeat",mimeType:"application/json",buffer:await readFile((await patternDownload.path())!)});
 await expect(page.getByText("Patrón editable restaurado.",{exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"E4 paso 1",exact:true})).toHaveAttribute("aria-pressed","true");
 await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await expect(page.getByText("1. Beat 140 BPM",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Deshacer",exact:true}).click();
 await expect(page.getByText("1. Beat 140 BPM",{exact:true})).toHaveCount(0);
 await page.getByRole("button",{name:"Rehacer",exact:true}).click();
 await expect(page.getByText("1. Beat 140 BPM",{exact:true})).toBeVisible();
});

test("production app reloads offline after service worker installation",async({page,context})=>{
 await page.goto("/");
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
 const assets=await page.evaluate(async()=>{const keys=await caches.keys();const cache=await caches.open(keys.find(k=>k.startsWith("zk-studio:"))!);return (await cache.keys()).map(r=>r.url);});
 expect(assets.some(url=>url.includes("sequence.worker"))).toBe(true);
 expect(assets.some(url=>url.includes("pcm.worklet"))).toBe(true);
 expect(assets.some(url=>url.endsWith("/index.html"))).toBe(true);
 const diagnostics:string[]=[];
 page.on("pageerror",e=>diagnostics.push("pageerror: "+e.message));
 page.on("requestfailed",r=>diagnostics.push("requestfailed: "+r.url()+" "+r.failure()?.errorText));
 page.on("console",m=>{if(m.type()==="error")diagnostics.push("console: "+m.text());});
 await context.setOffline(true);
 try{
  const checks=await page.evaluate(async()=>{const html=await fetch("index.html");const body=await html.text();const modulePath=body.match(/<script[^>]+src="([^"]+)"/)?.[1];const js=modulePath?await fetch(modulePath):null;return {status:html.status,modulePath,jsStatus:js?.status,jsType:js?.headers.get("content-type")};});
  expect(checks.status).toBe(200);expect(checks.jsStatus).toBe(200);
  await page.goto("/?offline=1");
  await expect(page.getByRole("heading",{name:/ZK Music PRO/}),JSON.stringify(diagnostics)).toBeVisible();
  await expect(page.getByRole("button",{name:"Grabar y crear canción",exact:true})).toBeEnabled();
  const artwork=await page.evaluate(async()=>{const r=await fetch("/art/japan-neon.svg");return {status:r.status,type:r.headers.get("content-type")};});expect(artwork.status).toBe(200);expect(artwork.type).toContain("image/svg+xml");
  await page.getByRole("button",{name:"Abrir mezclador multipista"}).click();
  await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
  await page.getByRole("combobox",{name:"Compases del beat",exact:true}).selectOption("1");
  await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
  await expect(page.getByText("1. Beat 140 BPM",{exact:true})).toBeVisible();
 }catch(error){console.error("offline diagnostic",JSON.stringify(diagnostics),page.url(),(await page.locator("body").innerText().catch(()=>"")).slice(0,1000));throw error;}
 finally{await context.setOffline(false);}
});

test("recovers an unsaved arrangement without replacing a saved project",async({page})=>{
 await page.goto("/");
 await page.getByRole("button",{name:"Abrir mezclador multipista"}).click();
 await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Compases del beat",exact:true}).selectOption("1");
 await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await page.getByLabel("Nombre del proyecto",{exact:true}).fill("Sesión recuperable");
 await expect(page.getByText("Respaldo de recuperación guardado.",{exact:true})).toBeVisible();
 await page.reload();
 await page.getByRole("button",{name:"Abrir mezclador multipista"}).click();
 await page.getByRole("button",{name:"Recuperar sesión",exact:true}).click();
 await expect(page.getByLabel("Nombre del proyecto",{exact:true})).toHaveValue("Sesión recuperable");
 await expect(page.getByText("1. Beat 140 BPM",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Guardar proyecto",exact:true}).click();
 await expect(page.getByText("Proyecto guardado localmente.",{exact:true})).toBeVisible();
 await expect(page.getByRole("combobox",{name:"Proyectos guardados",exact:true}).locator("option")).toHaveCount(2);
});

test("cancelled deletion retains a take and confirmed deletion persists",async({page})=>{
 await page.goto("/");
 await page.getByRole("combobox",{name:"Modo de captura",exact:true}).selectOption("dry");
 await page.getByRole("button",{name:"Grabar",exact:true}).click();
 await expect(page.getByRole("button",{name:"Detener",exact:true})).toBeEnabled();
 await page.waitForTimeout(500);
 await page.getByRole("button",{name:"Detener",exact:true}).click();
 await expect(page.getByText("Toma WAV de 24 bits guardada localmente.")).toBeVisible();
 await page.getByRole("button",{name:/Eliminar Toma/}).click();
 await page.getByRole("button",{name:"Cancelar eliminación",exact:true}).click();
 await expect(page.getByRole("button",{name:"WAV",exact:true})).toHaveCount(1);
 await page.getByRole("button",{name:/Eliminar Toma/}).click();
 await page.getByRole("button",{name:"Confirmar eliminación",exact:true}).click();
 await expect(page.getByText("Toma eliminada del almacenamiento local.",{exact:true})).toBeVisible();
 await page.reload();
 await expect(page.getByRole("button",{name:"WAV",exact:true})).toHaveCount(0);
});

test("a processor interruption preserves captured blocks as a partial WAV",async({page})=>{
 await page.addInitScript(()=>{
  const Native=window.AudioWorkletNode;
  class InstrumentedWorklet extends Native{
   constructor(context:BaseAudioContext,name:string,options?:AudioWorkletNodeOptions){
    super(context,name,options);
    if(name==="zk-pcm-capture-v1")window.addEventListener("zk-test-interrupt",()=>this.dispatchEvent(new Event("processorerror")),{once:true});
   }
  }
  window.AudioWorkletNode=InstrumentedWorklet;
 });
 await page.goto("/");
 await page.getByRole("combobox",{name:"Modo de captura",exact:true}).selectOption("dry");
 await page.getByRole("button",{name:"Grabar",exact:true}).click();
 await expect(page.getByRole("button",{name:"Detener",exact:true})).toBeEnabled();
 await page.waitForTimeout(800);
 await page.evaluate(()=>window.dispatchEvent(new Event("zk-test-interrupt")));
 await expect(page.getByText(/Toma parcial WAV guardada localmente/)).toBeVisible();
 const downloadPromise=page.waitForEvent("download");
 await page.getByRole("button",{name:"WAV",exact:true}).click();
 const download=await downloadPromise;
 const wav=await readFile((await download.path())!);
 expect(wav.toString("ascii",0,4)).toBe("RIFF");
 expect(wav.readUInt32LE(40)).toBeGreaterThan(4096*3);
 await page.reload();
 await expect(page.getByRole("button",{name:"WAV",exact:true})).toHaveCount(1);
});

test("WAV export survives a failed encoding worker",async({page})=>{
 await page.addInitScript(()=>{
  const Native=window.Worker;
  window.Worker=class extends Native{
   private failExport:boolean;
   constructor(url:string|URL,options?:WorkerOptions){super(url,options);this.failExport=String(url).includes("capture-export.worker");}
   postMessage(message:unknown,options?:any){if(this.failExport)throw new Error("Simulated encoder failure");super.postMessage(message,options);}
  };
 });
 await page.goto("/");
 await page.getByRole("combobox",{name:"Modo de captura",exact:true}).selectOption("dry");
 await page.getByRole("button",{name:"Grabar",exact:true}).click();
 await expect(page.getByRole("button",{name:"Detener",exact:true})).toBeEnabled();
 await page.waitForTimeout(600);
 await page.getByRole("button",{name:"Detener",exact:true}).click();
 await expect(page.getByText("Toma WAV de 24 bits guardada localmente.")).toBeVisible();
 const download=page.waitForEvent("download");await page.getByRole("button",{name:"WAV",exact:true}).click();
 const wav=await readFile((await (await download).path())!);
 expect(wav.toString("ascii",0,4)).toBe("RIFF");expect(wav.readUInt16LE(34)).toBe(24);expect(wav.readUInt32LE(40)).toBeGreaterThan(5000);
});

test("arrangement duplication and save-as preserve independent named projects",async({page})=>{
 await page.goto("/");
 await page.getByRole("button",{name:"Abrir mezclador multipista"}).click();
 await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Compases del beat",exact:true}).selectOption("1");
 await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await page.getByLabel("Nombre pista 1",{exact:true}).fill("Base");
 await page.getByRole("button",{name:"Duplicar pista 1",exact:true}).click();
 await expect(page.getByText("2. Base · Copia",{exact:true})).toBeVisible();
 await page.getByLabel("Nombre pista 2",{exact:true}).fill("Doblaje");
 await page.getByRole("button",{name:"Subir pista 2",exact:true}).click();
 await expect(page.getByLabel("Nombre pista 1",{exact:true})).toHaveValue("Doblaje");
 await page.getByLabel("Nombre del proyecto",{exact:true}).fill("Sesión original");
 await page.getByRole("button",{name:"Guardar proyecto",exact:true}).click();
 await expect(page.getByText("Proyecto guardado localmente.",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Guardar copia del proyecto",exact:true}).click();
 await expect(page.getByLabel("Nombre del proyecto",{exact:true})).toHaveValue("Sesión original · Copia");
 await expect(page.getByRole("combobox",{name:"Proyectos guardados",exact:true}).locator("option")).toHaveCount(3);
 await page.getByRole("combobox",{name:"Proyectos guardados",exact:true}).selectOption({label:"Sesión original · 2 pistas"});
 await page.getByRole("button",{name:"Cargar proyecto",exact:true}).click();
 await expect(page.getByLabel("Nombre del proyecto",{exact:true})).toHaveValue("Sesión original");
 await expect(page.getByLabel("Nombre pista 1",{exact:true})).toHaveValue("Doblaje");
});

test("track signal meter responds to playback, mute and stop",async({page})=>{
 await page.goto("/");
 await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();
 await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await expect(page.getByText("1. Beat 140 BPM",{exact:true})).toBeVisible();
 const meter=page.getByRole("meter",{name:"Nivel pista 1",exact:true});
 await expect(meter).toHaveAttribute("aria-valuenow","-90");
 await page.getByRole("button",{name:"Reproducir pistas",exact:true}).click();
 await expect(page.getByRole("button",{name:"Pausar pistas",exact:true})).toBeVisible();
 await expect.poll(async()=>Number(await meter.getAttribute("aria-valuenow")),{timeout:3000,intervals:[50,100,200]}).toBeGreaterThan(-50);
 await page.getByRole("button",{name:"Silenciar pista 1",exact:true}).click();
 await expect.poll(async()=>Number(await meter.getAttribute("aria-valuenow")),{timeout:2000}).toBeLessThan(-60);
 await page.getByRole("button",{name:"Detener pistas",exact:true}).click();
 await expect(meter).toHaveAttribute("aria-valuenow","-90");
});

test("recording and WAV export do not send audio to a network endpoint",async({page,context})=>{
 const violations:string[]=[];
 context.on("request",request=>{
  const u=new URL(request.url());
  if(!["http:","https:"].includes(u.protocol))return;
  if(u.origin!=="http://127.0.0.1:4173"||!["GET","HEAD"].includes(request.method())||request.postData()!==null)violations.push(request.method()+" "+u.origin+u.pathname);
 });
 await page.goto("/");
 await page.getByRole("combobox",{name:"Modo de captura",exact:true}).selectOption("dry");
 await page.getByRole("button",{name:"Grabar",exact:true}).click();
 await expect(page.getByRole("button",{name:"Detener",exact:true})).toBeEnabled();
 await page.waitForTimeout(600);
 await page.getByRole("button",{name:"Detener",exact:true}).click();
 await expect(page.getByText("Toma WAV de 24 bits guardada localmente.")).toBeVisible();
 const event=page.waitForEvent("download");await page.getByRole("button",{name:"WAV",exact:true}).click();
 const wav=await readFile((await (await event).path())!);expect(wav.toString("ascii",0,4)).toBe("RIFF");
 expect(violations).toEqual([]);
});

test("installation helper reports offline readiness and network transitions",async({page,context})=>{
 await page.goto("/");
 const status=page.getByRole("status",{name:"Estado sin conexión"});
 const diagnostics:string[]=[];
 page.on("console",m=>{if(m.type()==="error"||m.type()==="warning")diagnostics.push(m.text());});
 try{
  await expect(status).toContainText("Recursos sin conexión preparados",{timeout:20000});
 }catch(error){
  console.error("installation diagnostic",JSON.stringify({messages:diagnostics,state:await page.evaluate(async()=>({secure:isSecureContext,controller:navigator.serviceWorker.controller?.state,registrations:(await navigator.serviceWorker.getRegistrations()).map(r=>({scope:r.scope,active:r.active?.state,installing:r.installing?.state,waiting:r.waiting?.state})),caches:await caches.keys()}))}));
  throw error;
 }
 await page.getByRole("button",{name:"Ayuda de instalación",exact:true}).click();
 await expect(page.getByText(/Requiere HTTPS o localhost/)).toBeVisible();
 await context.setOffline(true);
 try{await expect(status).toContainText("Sin conexión");}finally{await context.setOffline(false);}
 await expect(status).toContainText("Con conexión");
});

test("closing immediately preserves current edits and saving another project keeps prior recovery",async({page})=>{
 await page.goto("/");
 const open=async()=>{await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();};
 const add=async()=>{await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();await page.getByRole("combobox",{name:"Compases del beat",exact:true}).selectOption("1");await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();};
 await open();await add();
 await page.getByLabel("Nombre del proyecto",{exact:true}).fill("Sesión rápida");
 await page.getByRole("button",{name:"Cerrar mezclador",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Mezclador multipista",exact:true})).toHaveCount(0);
 await open();
 await expect(page.getByText("Se encontró una sesión sin guardar: Sesión rápida",{exact:true})).toBeVisible();
 await add();await page.getByLabel("Nombre del proyecto",{exact:true}).fill("Otro proyecto");
 await page.getByRole("button",{name:"Guardar proyecto",exact:true}).click();
 await expect(page.getByText("Proyecto guardado localmente.",{exact:true})).toBeVisible();
 await expect(page.getByText("Se encontró una sesión sin guardar: Sesión rápida",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Cerrar mezclador",exact:true}).click();await open();
 await page.getByRole("button",{name:"Recuperar sesión",exact:true}).click();
 await expect(page.getByLabel("Nombre del proyecto",{exact:true})).toHaveValue("Sesión rápida");
 await expect(page.getByText("1. Beat 140 BPM",{exact:true})).toBeVisible();
});

test("vocal parallel compressor preference survives reload and processed microphone records",async({page})=>{
 await page.goto("/");
 const control=page.getByRole("slider",{name:"Compresión paralela vocal",exact:true});
 await control.fill("45");await expect(control).toHaveValue("45");
 await page.reload();await expect(control).toHaveValue("45");
 await page.getByRole("combobox",{name:"Modo de captura",exact:true}).selectOption("vocal");
 await page.getByRole("button",{name:"Grabar",exact:true}).click();
 await expect(page.getByRole("button",{name:"Detener",exact:true})).toBeEnabled();
 await page.waitForTimeout(1000);
 await page.getByRole("button",{name:"Detener",exact:true}).click();
 await expect(page.getByText("Toma WAV de 24 bits guardada localmente.")).toBeVisible();
});

test("32-track session imports, mixes, saves and reopens without truncation",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();
 const frames=4800,b=Buffer.alloc(44+frames*2);
 b.write("RIFF",0);b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(48000,24);b.writeUInt32LE(96000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(frames*2,40);
 for(let i=0;i<frames;i++)b.writeInt16LE(Math.round(300*Math.sin(i*.05)),44+i*2);
 const files=Array.from({length:32},(_,i)=>({name:"stem_"+(i+1)+".wav",mimeType:"audio/wav",buffer:b}));
 await page.getByLabel("Importar pistas",{exact:true}).setInputFiles([...files,{name:"overflow.wav",mimeType:"audio/wav",buffer:b}]);
 await expect(page.getByText(/Selecciona hasta 32 archivos más/)).toBeVisible();await expect(page.getByRole("slider",{name:"Mover pista 1",exact:true})).toHaveCount(0);
 await page.getByLabel("Importar pistas",{exact:true}).setInputFiles(files);
 await expect(page.getByRole("slider",{name:"Mover pista 32",exact:true})).toBeVisible();
 await expect(page.getByLabel("Importar pistas",{exact:true})).toBeDisabled();
 await page.getByRole("button",{name:"Preescuchar mezcla",exact:true}).click();await expect(page.locator(".mix-studio .editor-preview audio")).toBeVisible();
 await page.getByRole("button",{name:"Guardar proyecto",exact:true}).click();await expect(page.getByText("Proyecto guardado localmente.",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Cerrar mezclador",exact:true}).click();await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Cargar proyecto",exact:true}).click();
 await expect(page.getByRole("slider",{name:"Mover pista 32",exact:true})).toBeVisible();
});

test("dual PRO captures both matched 24-bit files and persists them together",async({page})=>{
 await page.goto("/");
 await page.getByRole("combobox",{name:"Modo de captura",exact:true}).selectOption("dual");
 await page.getByRole("button",{name:"Grabar",exact:true}).click();
 await expect(page.getByRole("button",{name:"Detener",exact:true})).toBeEnabled();
 await page.waitForTimeout(1000);
 await page.getByRole("button",{name:"Detener",exact:true}).click();
 await expect(page.getByText("Dos tomas sincronizadas WAV guardadas localmente.",{exact:true})).toBeVisible();
 const cards=page.getByRole("region",{name:"Tomas grabadas"}).locator(".take-card");
 await expect(cards).toHaveCount(2);
 const buffers:Buffer[]=[];
 for(let i=0;i<2;i++){const download=page.waitForEvent("download");await cards.nth(i).getByRole("button",{name:"WAV",exact:true}).click();buffers.push(await readFile((await (await download).path())!));}
 expect(buffers.map(b=>b.readUInt16LE(22)).sort()).toEqual([1,2]);
 expect(buffers.every(b=>b.readUInt16LE(34)===24&&b.subarray(44).some(v=>v!==0))).toBe(true);
 expect(buffers[0].readUInt32LE(40)/buffers[0].readUInt16LE(32)).toEqual(buffers[1].readUInt32LE(40)/buffers[1].readUInt16LE(32));
 await page.reload();await expect(page.getByRole("region",{name:"Tomas grabadas"}).locator(".take-card")).toHaveCount(2);
});

test("vocal note editor analyzes a recording without replacing the original",async({page})=>{
 await page.goto("/");
 await page.getByRole("combobox",{name:"Modo de captura",exact:true}).selectOption("dry");
 await page.getByRole("button",{name:"Grabar",exact:true}).click();await expect(page.getByRole("button",{name:"Detener",exact:true})).toBeEnabled();
 await page.waitForTimeout(1500);await page.getByRole("button",{name:"Detener",exact:true}).click();await expect(page.getByText("Toma WAV de 24 bits guardada localmente.")).toBeVisible();
 await page.getByRole("button",{name:"Editar",exact:true}).click();
 const editor=page.getByRole("region",{name:"Editor de afinación vocal",exact:true});
 await editor.getByRole("combobox",{name:"Tonalidad vocal",exact:true}).selectOption("9");await editor.getByRole("combobox",{name:"Escala vocal",exact:true}).selectOption("minor");await editor.getByRole("slider",{name:"Fuerza de afinación",exact:true}).fill("75");await expect(editor.getByRole("slider",{name:"Fuerza de afinación",exact:true})).toHaveValue("75");
 await editor.getByRole("button",{name:"Analizar notas vocales",exact:true}).click();
 await expect(editor.locator("p[role=status]")).toHaveText(/regiones detectadas|No se detectaron notas vocales suficientemente claras/,{timeout:30000});
 if(await editor.getByRole("slider",{name:"Corrección de nota vocal",exact:true}).count()){await editor.getByRole("button",{name:"Afinar según escala",exact:true}).click();await editor.getByRole("slider",{name:"Corrección de nota vocal",exact:true}).fill("50");}
 await page.getByRole("button",{name:"Guardar copia WAV",exact:true}).click();await expect(page.getByText("Copia editada guardada localmente.")).toBeVisible();await expect(page.getByRole("button",{name:"WAV",exact:true})).toHaveCount(2);
});

test("instrumental handoff loads audio and tempo in Dual PRO and preserves editable project",async({page})=>{
 await page.goto("/");
 await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();
 await page.getByRole("textbox",{name:"Nombre del proyecto",exact:true}).fill("Instrumental de prueba");
 await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("slider",{name:"Tempo del beat",exact:true}).fill("100");
 await page.getByRole("combobox",{name:"Compases del beat",exact:true}).selectOption("1");
 await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await page.getByRole("button",{name:"Usar mezcla como instrumental",exact:true}).click();
 await expect(page.getByText("Instrumental del estudio cargada. Proyecto guardado. Dual PRO listo para grabar.",{exact:true})).toBeVisible({timeout:30000});
 await expect(page.getByRole("combobox",{name:"Modo de captura",exact:true})).toHaveValue("dual");
 await expect(page.getByText("Instrumental de prueba · Base.wav",{exact:true})).toBeVisible();
 await expect(page.getByRole("button",{name:"Grabar",exact:true})).toBeEnabled();
 await page.getByRole("button",{name:"Grabar",exact:true}).click();
 await expect(page.getByRole("button",{name:"Detener",exact:true})).toBeEnabled();
 await page.waitForTimeout(1000);
 await page.getByRole("button",{name:"Detener",exact:true}).click();
 await expect(page.getByText("Dos tomas sincronizadas WAV guardadas localmente.",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();
 await page.getByRole("button",{name:"Cargar proyecto",exact:true}).click();
 await expect(page.getByRole("textbox",{name:"Nombre del proyecto",exact:true})).toHaveValue("Instrumental de prueba");
 await expect(page.getByRole("slider",{name:"Tempo del proyecto",exact:true})).toHaveValue("100");
 await expect(page.getByRole("textbox",{name:"Nombre pista 1",exact:true})).toHaveValue("Beat 100 BPM");
});

test("a recorded dry take can enter the automatic producer without file export",async({page})=>{
 test.setTimeout(120000);
 await page.goto("/");await page.getByRole("combobox",{name:"Modo de captura",exact:true}).selectOption("dry");await page.getByRole("button",{name:"Grabar",exact:true}).click();await expect(page.getByRole("button",{name:"Detener",exact:true})).toBeEnabled();await page.waitForTimeout(1200);await page.getByRole("button",{name:"Detener",exact:true}).click();await expect(page.getByText("Toma WAV de 24 bits guardada localmente.")).toBeVisible();
 await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("combobox",{name:"Toma guardada para producción",exact:true}).selectOption({index:1});await page.getByRole("button",{name:"Añadir toma al productor",exact:true}).click();await expect(page.getByRole("button",{name:"Quitar voz 1",exact:true})).toBeVisible();await page.getByRole("combobox",{name:"Tipo de interpretación vocal"}).selectOption("rap");
 await page.getByRole("button",{name:"Producir canción desde mi voz",exact:true}).click();await expect(page.getByRole("region",{name:"Resultado de producción automática"}).getByRole("status")).toHaveText(/Canción producida y proyecto guardado.*1 voces/,{timeout:90000});
});

test("quick microphone workflow captures and produces a song without manual import",async({page})=>{
 test.setTimeout(120000);await page.goto("/");
 await page.getByRole("combobox",{name:"Género de grabación automática",exact:true}).selectOption("trap");
 await page.getByRole("button",{name:"Grabar y crear canción",exact:true}).click();
 const stop=page.getByRole("button",{name:"Detener y crear canción",exact:true});await expect(stop).toBeEnabled();await page.waitForTimeout(1500);await stop.click();
 const result=page.getByRole("region",{name:"Resultado de producción automática",exact:true});await expect(result.getByRole("status")).toHaveText(/Canción producida y proyecto guardado.*1 voces/,{timeout:90000});
 await expect(page.getByRole("textbox",{name:"Nombre pista 1",exact:true})).toHaveValue("Voz · afinada y limpia");await expect(page.getByRole("textbox",{name:"Nombre pista 2",exact:true})).toHaveValue("Instrumental · trap");await expect(result.getByRole("button",{name:"Descargar canción WAV",exact:true})).toBeEnabled();
});

test("integrated RNNoise runs real embedded model and saves a nondestructive WAV",async({page})=>{test.setTimeout(90000);await page.goto("/");await page.getByRole("combobox",{name:"Modo de captura",exact:true}).selectOption("dry");await page.getByRole("button",{name:"Grabar",exact:true}).click();await expect(page.getByRole("button",{name:"Detener",exact:true})).toBeEnabled();await page.waitForTimeout(1200);await page.getByRole("button",{name:"Detener",exact:true}).click();await expect(page.getByText("Toma WAV de 24 bits guardada localmente.")).toBeVisible();await page.getByRole("button",{name:"Editar",exact:true}).click();const neural=page.getByRole("region",{name:"ZK Neural Voice"});await expect(neural.getByRole("combobox",{name:"Motor neuronal"})).toHaveValue("embedded");await page.route("**/api/neural-voice",route=>route.abort());await neural.getByRole("button",{name:"Probar limpieza neuronal"}).click();await expect(neural.getByRole("status")).toHaveText(/Preescucha neuronal lista/,{timeout:65000});await expect(neural.getByRole("button",{name:"Guardar copia neuronal"})).toBeEnabled();await neural.getByRole("button",{name:"Guardar copia neuronal"}).click();await expect(page.getByText("Copia editada guardada localmente.")).toBeVisible();await expect(page.getByRole("button",{name:"WAV",exact:true})).toHaveCount(2);});
