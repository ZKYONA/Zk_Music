import {test,expect} from "@playwright/test";
import {mkdir} from "node:fs/promises";
test("studio menu navigates real tools and produces actual UI screenshots",async({page})=>{
 await page.setViewportSize({width:1440,height:1000});
 await page.goto("/");
 const menu=page.getByRole("navigation",{name:"Menú del estudio"});
 await expect(menu).toBeVisible();
 const art=await page.request.get("/art/sakura-studio.svg");expect(art.ok()).toBe(true);expect(art.headers()["content-type"]).toContain("image/svg+xml");
 await expect(page.locator(".sakura-hero")).toBeVisible();
 await expect(page.getByRole("region",{name:"Generador rápido de beat"})).toBeVisible();
 expect((await page.request.get("/art/japan-neon.svg")).ok()).toBe(true);
 await expect(page.getByRole("button",{name:"Mezclador 32 pistas · EQ y dinámica"})).toBeVisible();
 await expect(menu.getByRole("button",{name:"Grabación PCM",exact:true})).toHaveAttribute("aria-current","location");
 await mkdir("ui-preview",{recursive:true});
 await expect(page.getByRole("button",{name:"Grabar",exact:true})).toBeVisible();
 await expect(page.locator(".recording-library")).toBeVisible();
 await expect(page.getByRole("region",{name:"Grabar y producir automáticamente"}).getByRole("button",{name:"Grabar y crear canción",exact:true})).toBeInViewport();
 await page.screenshot({path:"ui-preview/01-menu-desktop.png",animations:"disabled"});
 await menu.getByRole("button",{name:"Beat Lab MIDI",exact:true}).click();
 await expect(page.getByRole("button",{name:"Kick paso 1",exact:true})).toBeVisible();
 await page.getByRole("combobox",{name:"Compases del beat",exact:true}).selectOption("1");
 await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await expect(page.getByText("1. Beat 140 BPM",{exact:true})).toBeVisible();
 await menu.getByRole("button",{name:"Mezclador 32 pistas",exact:true}).click();
 await expect(menu.getByRole("button",{name:"Mezclador 32 pistas",exact:true})).toHaveAttribute("aria-current","location");
 const desk=page.getByRole("region",{name:"Mesa de mezcla rápida",exact:true});
 await expect(desk).toBeVisible();
 await page.getByRole("slider",{name:"Fader canal 1",exact:true}).fill("-6");
 await expect(page.getByRole("slider",{name:"Fader canal 1",exact:true})).toHaveValue("-6");
 await page.getByRole("button",{name:"Mute canal 1",exact:true}).click();
 await expect(page.getByRole("button",{name:"Silenciar pista 1",exact:true})).toHaveAttribute("aria-pressed","true");
 await page.getByRole("button",{name:"Mute canal 1",exact:true}).click();
 await page.getByRole("button",{name:"Inspeccionar clip 1",exact:true}).click();
 await expect(page.getByRole("article",{name:"Editor de pista 1",exact:true})).toBeFocused();
 await page.getByRole("button",{name:"Duplicar pista 1",exact:true}).click();
 await page.getByRole("button",{name:"Duplicar pista 2",exact:true}).click();
 await page.getByRole("textbox",{name:"Nombre pista 1",exact:true}).fill("Base");
 await page.getByRole("textbox",{name:"Nombre pista 2",exact:true}).fill("Variación");
 await page.getByRole("textbox",{name:"Nombre pista 3",exact:true}).fill("Ritmo");
 await page.getByRole("slider",{name:"Mover pista 2",exact:true}).press("Shift+ArrowRight");
 await desk.scrollIntoViewIfNeeded();
 await desk.screenshot({path:"ui-preview/04-mixer-channels.png",animations:"disabled"});
 await page.screenshot({path:"ui-preview/02-mixer-desktop.png",animations:"disabled"});
 await menu.getByRole("button",{name:"Proyectos Local",exact:true}).click();
 await expect(page.getByRole("button",{name:"Guardar proyecto",exact:true})).toBeVisible();
 await menu.getByRole("button",{name:"Procesamiento vocal FX",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Mejora de voz local",exact:true})).toBeVisible();
 await menu.getByRole("button",{name:"Grabación PCM",exact:true}).click();
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(()=>window.scrollTo(0,0));
 await expect(menu).toBeVisible();
 await page.screenshot({path:"ui-preview/03-menu-mobile.png",animations:"disabled"});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(392);
});

test("Japanese dashboard quick beat creates a real editable instrumental",async({page})=>{test.setTimeout(120000);await page.goto("/");await page.getByRole("combobox",{name:"Duración del beat rápido"}).selectOption("15");await page.getByRole("button",{name:"Generar beat automático",exact:true}).click();const result=page.getByRole("region",{name:"Resultado de producción automática"});await expect(result.getByRole("status")).toHaveText(/Canción producida y proyecto guardado.*0 voces.*Auto Improve:/,{timeout:90000});await expect(page.getByRole("textbox",{name:"Nombre pista 1",exact:true})).toHaveValue("Instrumental · reggaeton");await expect(result.getByRole("button",{name:"Descargar canción WAV"})).toBeEnabled();});

test("dashboard PRO stems are separate editable tracks with independent bass command",async({page})=>{test.setTimeout(120000);await page.goto("/");await page.getByRole("combobox",{name:"Duración del beat rápido"}).selectOption("15");await page.getByRole("checkbox",{name:"Pistas independientes PRO"}).check();await page.getByRole("button",{name:"Generar beat automático",exact:true}).click();const result=page.getByRole("region",{name:"Resultado de producción automática"});await expect(result.getByRole("status")).toHaveText(/3 pistas de instrumental/,{timeout:90000});await expect(page.getByRole("textbox",{name:"Nombre pista 1",exact:true})).toHaveValue("Batería · reggaeton");await expect(page.getByRole("textbox",{name:"Nombre pista 2",exact:true})).toHaveValue("Bajo · reggaeton");await expect(page.getByRole("textbox",{name:"Nombre pista 3",exact:true})).toHaveValue("Melodía y acordes · reggaeton");const commands=page.getByRole("region",{name:"Asistente de mezcla por instrucciones"});await commands.getByRole("button",{name:"Bajo más potente",exact:true}).click();await expect(commands.getByRole("button",{name:"Aplicar cambio musical"})).toBeEnabled();await commands.getByRole("button",{name:"Aplicar cambio musical"}).click();await expect(commands.getByRole("status")).toHaveText(/Ajuste aplicado/);});

test("Latin guitar fusion works in the automatic desktop-style beat dashboard",async({page})=>{test.setTimeout(120000);await page.goto("/");await page.getByRole("combobox",{name:"Género de grabación automática"}).selectOption("latin-guitar");await page.getByRole("combobox",{name:"Duración del beat rápido"}).selectOption("15");await page.getByRole("checkbox",{name:"Pistas independientes PRO"}).check();await page.getByRole("button",{name:"Generar beat automático",exact:true}).click();const result=page.getByRole("region",{name:"Resultado de producción automática"});await expect(result.getByRole("status")).toHaveText(/102 BPM.*3 pistas de instrumental/,{timeout:90000});await expect(page.getByRole("textbox",{name:"Nombre pista 3",exact:true})).toHaveValue("Melodía y acordes · latin-guitar");});

test("Hit Lab renders three alternatives, auditions one and saves an editable copy",async({page})=>{test.setTimeout(180000);await page.goto("/");await page.getByRole("combobox",{name:"Duración del beat rápido"}).selectOption("15");await page.getByRole("checkbox",{name:"Pistas independientes PRO"}).check();await page.getByRole("button",{name:"Generar beat automático",exact:true}).click();const result=page.getByRole("region",{name:"Resultado de producción automática"});await expect(result.getByRole("status")).toHaveText(/Canción producida y proyecto guardado/,{timeout:90000});const lab=page.getByRole("region",{name:"ZK Hit Lab"});const projects=page.getByRole("combobox",{name:"Proyectos guardados",exact:true});await expect(projects.locator("option")).toHaveCount(2);await lab.getByRole("button",{name:"Generar 3 versiones",exact:true}).click();await expect(lab.getByRole("status",{name:"Estado de generación Hit Lab"})).toHaveText("3 versiones listas. Compara antes de elegir.",{timeout:120000});await expect(lab.getByRole("status",{name:"Revisión técnica de mezclas"})).toHaveText(/Recomendación técnica:|Sin preferencia automática/);await lab.getByRole("button",{name:"Escuchar versión Impacto urbano",exact:true}).click();await expect(lab.getByRole("button",{name:"Escuchar versión Impacto urbano",exact:true})).toHaveAttribute("aria-pressed","true");await expect(lab.locator("audio")).toHaveAttribute("src",/^blob:/);await lab.getByRole("button",{name:"Guardar versión elegida como copia",exact:true}).click();await expect(page.getByText("Versión elegida guardada como copia. Original conservado.",{exact:true})).toBeVisible();await expect(projects.locator("option")).toHaveCount(3);await expect(page.getByRole("combobox",{name:"Preset de masterización",exact:true})).toHaveValue("loud");await expect(page.getByRole("textbox",{name:"Nombre pista 2",exact:true})).toHaveValue("Bajo · reggaeton");});

test("Composition Lab creates three actual arrangements and saves only the chosen project",async({page})=>{test.setTimeout(240000);await page.goto("/");await page.getByRole("combobox",{name:"Duración del beat rápido"}).selectOption("15");await page.getByRole("checkbox",{name:"Comparar composiciones rápidas"}).check();const auto=page.getByRole("checkbox",{name:"Guardar recomendación rápida automática"});await expect(auto).toBeVisible();await auto.check();await auto.uncheck();await page.getByRole("button",{name:"Generar beat automático",exact:true}).click();const lab=page.getByRole("region",{name:"ZK Composition Lab"});await expect(lab.getByRole("button",{name:"Elegir composición Rítmica"})).toBeVisible({timeout:180000});await expect(lab.getByRole("status",{name:"Revisión técnica de composiciones"})).toHaveText(/Recomendación técnica:|Sin preferencia automática/);const projects=page.getByRole("combobox",{name:"Proyectos guardados",exact:true});await expect(projects.locator("option")).toHaveCount(1);await lab.getByRole("button",{name:"Elegir composición Rítmica"}).click();await expect(lab.locator("audio")).toHaveAttribute("src",/^blob:/);await lab.getByRole("button",{name:"Guardar composición elegida"}).click();await expect(projects.locator("option")).toHaveCount(2);await expect(page.getByRole("textbox",{name:"Nombre del proyecto",exact:true})).toHaveValue(/Rítmica/);await expect(page.getByRole("textbox",{name:"Nombre pista 1",exact:true})).toHaveValue("Instrumental · reggaeton");});

test("Signature opt-in persists, suggests preferences and allows deletion",async({page})=>{await page.addInitScript(()=>{if(!localStorage.getItem("signature-test-init")){localStorage.setItem("signature-test-init","1");localStorage.setItem("zk-music:signature:v1",JSON.stringify({enabled:true,composition:{classic:0,melodic:3,rhythmic:0},mix:{balanced:0,club:2,natural:0}}));}});await page.goto("/");const panel=page.getByRole("region",{name:"ZK Signature",exact:true});await expect(panel.getByText("Melódica",{exact:true})).toBeVisible();await expect(panel.getByText("Impacto urbano",{exact:true})).toBeVisible();const apply=page.getByRole("checkbox",{name:"Aplicar mi sonido Signature"});await apply.check();await expect(apply).toBeChecked();await page.reload();await expect(apply).not.toBeChecked();await expect(panel.getByText("Melódica",{exact:true})).toBeVisible();page.once("dialog",d=>d.accept());await panel.getByRole("button",{name:"Reiniciar preferencias musicales"}).click();await expect(panel.getByText("Sin preferencia",{exact:true})).toHaveCount(2);await expect(apply).toBeDisabled();});

test("Reference Match analyzes local audio against fresh production and invalidates changed offsets",async({page})=>{test.setTimeout(120000);await page.goto("/");await page.getByRole("combobox",{name:"Duración del beat rápido"}).selectOption("15");await page.getByRole("button",{name:"Generar beat automático",exact:true}).click();const lab=page.getByRole("region",{name:"ZK Reference Match"});await expect(lab).toBeVisible({timeout:90000});const n=48000,wav=Buffer.alloc(44+n*2);wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(48000,24);wav.writeUInt32LE(96000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)wav.writeInt16LE(Math.round(6000*Math.sin(2*Math.PI*1000*i/48000)),44+i*2);await lab.getByLabel("Audio de referencia",{exact:true}).setInputFiles({name:"test.wav",mimeType:"audio/wav",buffer:wav});await lab.getByRole("button",{name:"Comparar referencia"}).click();await expect(lab.getByRole("status")).toHaveText(/Comparación lista/,{timeout:45000});await expect(lab.getByText("Energía relativa por frecuencia")).toBeVisible();const eq=lab.getByRole("region",{name:"ZK Auto EQ Match"});await eq.getByRole("button",{name:"Probar corrección EQ"}).click();await expect(eq.getByRole("status")).toHaveText(/Sin ajuste justificado/);await expect(eq.getByRole("button",{name:"Guardar EQ como copia"})).toHaveCount(0);await lab.getByLabel("Inicio de la referencia (s)").fill("1");await expect(lab.getByRole("status")).toHaveCount(0);});
