import {test,expect} from "@playwright/test";
test("songwriter supports offline drafts, editable text and saved recovery",async({page})=>{
 await page.goto("/");
 await page.getByRole("navigation",{name:"Menú del estudio"}).getByRole("button",{name:"ZK AI Letras",exact:true}).click();
 await page.getByRole("textbox",{name:"Idea de canción"}).fill("Vuelvo a empezar");
 await page.getByRole("button",{name:"Crear borrador local",exact:true}).click();
 const lyrics=page.getByRole("textbox",{name:"Letra editable"});await expect(lyrics).toHaveValue(/Vuelvo a empezar/);
 await page.getByRole("textbox",{name:"Buscar rimas"}).fill("corazón");await expect(page.getByRole("button",{name:"canción",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Guardar borrador de letra",exact:true}).click();await page.reload();await expect(page.getByRole("textbox",{name:"Letra editable"})).toHaveValue(/Vuelvo a empezar/);
 await page.getByRole("checkbox",{name:"Usar modelo IA local (solo texto)"}).check();await expect(page.getByRole("combobox",{name:"Modelo IA local"})).toBeVisible();
});
test("genre suggestion creates an editable playable beat",async({page})=>{
 await page.goto("/");
 await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();
 await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Género sugerido"}).selectOption("reggaeton");
 await page.getByRole("button",{name:"Sugerir beat editable",exact:true}).click();
 await expect(page.getByRole("slider",{name:"Tempo del beat"})).toHaveValue("94");
 await expect(page.getByRole("region",{name:"Piano roll",exact:true})).toBeVisible();
 await expect(page.getByRole("combobox",{name:"Instrumento grabado principal"})).toHaveValue("guitar");
 await expect(page.getByRole("combobox",{name:"Instrumento de capa"})).toHaveValue("flute");
 await expect(page.getByRole("slider",{name:"Humanización del beat"})).toHaveValue("35");
 await expect(page.getByRole("combobox",{name:"Kit de batería"})).toHaveValue("808");
 await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("1");
 await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await expect(page.getByText("1. Beat 94 BPM",{exact:true})).toBeVisible();
});

test("song arrangement changes duration and can be rendered into the mixer",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("checkbox",{name:"Activar arreglo de canción"}).check();
 await expect(page.getByText(/32\/32 compases/)).toBeVisible();
 for(let i=6;i>=3;i--)await page.getByRole("button",{name:`Quitar sección ${i}`,exact:true}).click();
 await page.getByRole("combobox",{name:"Compases sección 1",exact:true}).selectOption("1");await page.getByRole("combobox",{name:"Compases sección 2",exact:true}).selectOption("1");
 await expect(page.getByText(/2\/32 compases/)).toBeVisible();
 await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();await expect(page.getByText("1. Canción 140 BPM",{exact:true})).toBeVisible();
});

test("acoustic kit loads bundled recordings and renders a WAV",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Kit de batería"}).selectOption("acoustic");
 await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("1");
 await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await expect(page.getByText("1. Beat 140 BPM",{exact:true})).toBeVisible();
});

 test("new styles support song arrangement and tempo override",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Género sugerido"}).selectOption("rnb");
 await page.getByRole("combobox",{name:"Emoción sugerida"}).selectOption("romantic");
 await page.getByRole("slider",{name:"Tempo sugerido",exact:true}).fill("90");
 await page.getByRole("checkbox",{name:"Sugerir arreglo de canción"}).check();
 await page.getByRole("button",{name:"Sugerir beat editable",exact:true}).click();
 await expect(page.getByRole("slider",{name:"Tempo del beat"})).toHaveValue("90");
 await expect(page.getByRole("combobox",{name:"Instrumento grabado principal"})).toHaveValue("guitar");
 await expect(page.getByText(/28\/32 compases/)).toBeVisible();
 });

test("virtual piano inserts chords into the selected step",async({page})=>{
 await page.goto("/");
 await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();
 await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("checkbox",{name:"Piano roll polifónico"}).check();
 const piano=page.getByRole("region",{name:"Piano virtual",exact:true});
 await piano.getByRole("checkbox",{name:"Insertar notas en el paso seleccionado"}).check();
 await piano.getByRole("button",{name:"Tocar C4",exact:true}).click();
 await piano.getByRole("button",{name:"Tocar E4",exact:true}).click();
 await piano.getByRole("button",{name:"Tocar G4",exact:true}).click();
 await expect(page.getByRole("button",{name:"C4 paso 1",exact:true})).toHaveAttribute("aria-pressed","true");
 await expect(page.getByRole("button",{name:"E4 paso 1",exact:true})).toHaveAttribute("aria-pressed","true");
 await expect(page.getByRole("button",{name:"G4 paso 1",exact:true})).toHaveAttribute("aria-pressed","true");
 await piano.getByRole("button",{name:"Paso siguiente",exact:true}).click();
 await piano.getByRole("group",{name:"Teclado musical"}).focus();
 await page.keyboard.press("a");
 await expect(page.getByRole("button",{name:"C4 paso 2",exact:true})).toHaveAttribute("aria-pressed","true");
 await piano.getByRole("button",{name:"Detener notas",exact:true}).click();
});

 test("personal sampler stores a real audio file, renders and survives reload",async({page})=>{
 const sr=48000,frames=4800,bytes=Buffer.alloc(44+frames*2);
 bytes.write("RIFF",0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write("WAVEfmt ",8);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);bytes.writeUInt32LE(sr,24);bytes.writeUInt32LE(sr*2,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write("data",36);bytes.writeUInt32LE(frames*2,40);
 for(let i=0;i<frames;i++)bytes.writeInt16LE(Math.round(10000*Math.sin(i*2*Math.PI*261.626/sr)),44+i*2);
 async function openPiano(){await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();await page.getByRole("checkbox",{name:"Piano roll polifónico"}).check();}
 await page.goto("/");await openPiano();
 await page.getByLabel("Importar muestra personal").setInputFiles({name:"nota-C4.wav",mimeType:"audio/wav",buffer:bytes});
 await expect(page.getByRole("combobox",{name:"Instrumento grabado principal"})).toHaveValue("custom");
 const sample=page.getByRole("combobox",{name:"Muestra personal",exact:true});const selected=await sample.inputValue();expect(selected).toMatch(/^[a-f0-9]{64}$/);
 await page.getByRole("checkbox",{name:"Añadir muestra al banco",exact:true}).check();
 await page.getByRole("combobox",{name:"Intensidad grabada",exact:true}).selectOption("40");
 const softer=Buffer.from(bytes);for(let i=0;i<frames;i++)softer.writeInt16LE(Math.round(4000*Math.sin(i*2*Math.PI*261.626/sr)+1000*Math.sin(i*4*Math.PI*261.626/sr)),44+i*2);
 await page.getByLabel("Importar muestra personal").setInputFiles({name:"suave-C4.wav",mimeType:"audio/wav",buffer:softer});
 await expect(page.getByRole("heading",{name:"Banco multisample · 2/12"})).toBeVisible();
 await expect(sample).toHaveValue(selected);
 await expect(page.getByRole("checkbox",{name:/Añadir suave-C4.wav/})).toBeChecked();
 await page.getByRole("button",{name:"C4 paso 1",exact:true}).click();
 await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("1");
 await page.getByRole("button",{name:"Generar preview del beat",exact:true}).click();
 await expect(page.locator(".beat-sequencer audio")).toBeVisible();
 await page.reload();await openPiano();
 await sample.selectOption(selected);await expect(page.getByRole("combobox",{name:"Instrumento grabado principal"})).toHaveValue("custom");
 });

test("track effects support live transport and offline mix preview",async({page})=>{
 await page.goto("/");
 await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();
 await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("4");
 await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await page.getByText("Efectos de ambiente y color · pista 1",{exact:true}).click();
 await page.getByRole("checkbox",{name:"Activar efectos pista 1"}).check();
 await page.getByRole("button",{name:"Eco urbano",exact:true}).click();
 await expect(page.getByRole("slider",{name:"Tiempo delay pista 1"})).toHaveValue("375");
 await page.getByRole("button",{name:"Reproducir pistas",exact:true}).click();
 await expect(page.getByRole("button",{name:"Pausar pistas",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Detener pistas",exact:true}).click();
 await page.getByRole("button",{name:"Preescuchar mezcla",exact:true}).click();
 await expect(page.locator(".mix-studio .editor-preview audio")).toBeVisible();
});

test("advanced effect presets expose chorus and peak protection",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("1");await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await page.getByText("Efectos de ambiente y color · pista 1",{exact:true}).click();await page.getByRole("checkbox",{name:"Activar efectos pista 1"}).check();
 await page.getByRole("button",{name:"Coros amplios",exact:true}).click();await expect(page.getByRole("slider",{name:"Chorus pista 1",exact:true})).toHaveValue("0.6");
 await page.getByRole("button",{name:"Control de picos",exact:true}).click();await expect(page.getByRole("slider",{name:"Protección de picos pista 1"})).toHaveValue("0.4");
 await page.getByRole("slider",{name:"Chorus pista 1",exact:true}).fill("0.5");await page.getByRole("button",{name:"Preescuchar mezcla",exact:true}).click();await expect(page.locator(".mix-studio .editor-preview audio")).toBeVisible();
});

test("project tempo grid aligns clips and survives a saved project",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("1");await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await expect(page.getByRole("slider",{name:"Mover pista 1",exact:true})).toBeVisible();
 await page.getByRole("slider",{name:"Tempo del proyecto",exact:true}).fill("120");
 await page.getByRole("combobox",{name:"Cuadrícula de clips"}).selectOption("beat");
 const clip=page.getByRole("slider",{name:"Mover pista 1",exact:true});await clip.focus();await page.keyboard.press("ArrowRight");await expect(clip).toHaveAttribute("aria-valuenow","0.5");
 await expect(page.getByRole("region",{name:"Cuadrícula musical"})).toBeVisible();
 await page.getByRole("button",{name:"Guardar proyecto",exact:true}).click();await expect(page.getByText("Proyecto guardado localmente.",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Cerrar mezclador",exact:true}).click();await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();
 await page.getByRole("button",{name:"Cargar proyecto",exact:true}).click();await expect(page.getByRole("slider",{name:"Tempo del proyecto",exact:true})).toHaveValue("120");await expect(page.getByRole("slider",{name:"Mover pista 1",exact:true})).toHaveAttribute("aria-valuenow","0.5");
});

test("repeat creates sequential editable clips and undo removes the entire batch",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("slider",{name:"Tempo del beat",exact:true}).fill("120");await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("1");await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await expect(page.getByRole("slider",{name:"Tempo del proyecto",exact:true})).toHaveValue("120");
 await page.getByRole("combobox",{name:"Repeticiones pista 1",exact:true}).selectOption("2");await page.getByRole("button",{name:"Repetir pista 1",exact:true}).click();
 await expect(page.getByRole("slider",{name:"Mover pista 3",exact:true})).toBeVisible();
 const second=Number(await page.getByRole("slider",{name:"Mover pista 2",exact:true}).getAttribute("aria-valuenow")),third=Number(await page.getByRole("slider",{name:"Mover pista 3",exact:true}).getAttribute("aria-valuenow"));expect(second).toBeGreaterThan(0);expect(third).toBeCloseTo(second*2,5);
 await page.getByRole("button",{name:"Deshacer",exact:true}).click();await expect(page.getByRole("slider",{name:"Mover pista 2",exact:true})).toHaveCount(0);
 await page.getByRole("combobox",{name:"Cuadrícula de clips"}).selectOption("bar");await page.getByRole("button",{name:"Guardar proyecto",exact:true}).click();await expect(page.getByText("Proyecto guardado localmente.",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Cerrar mezclador",exact:true}).click();await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Cargar proyecto",exact:true}).click();await expect(page.getByRole("combobox",{name:"Cuadrícula de clips"})).toHaveValue("bar");
});

test("group faders and mutes affect live and offline audio and survive project reload",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("4");await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await page.getByRole("combobox",{name:"Grupo pista 1",exact:true}).selectOption("drums");
 await page.getByRole("slider",{name:"Volumen grupo Batería",exact:true}).fill("-6");
 await page.getByRole("checkbox",{name:"Silenciar grupo Batería",exact:true}).check();
 await page.getByRole("button",{name:"Preescuchar mezcla",exact:true}).click();await expect(page.getByText("No hay pistas audibles.",{exact:true})).toBeVisible();
 await page.getByRole("checkbox",{name:"Silenciar grupo Batería",exact:true}).uncheck();
 await page.getByRole("button",{name:"Reproducir pistas",exact:true}).click();await expect(page.getByRole("button",{name:"Pausar pistas",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Detener pistas",exact:true}).click();await page.getByRole("button",{name:"Preescuchar mezcla",exact:true}).click();await expect(page.locator(".mix-studio .editor-preview audio")).toBeVisible();
 await page.getByRole("button",{name:"Guardar proyecto",exact:true}).click();await expect(page.getByText("Proyecto guardado localmente.",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Cerrar mezclador",exact:true}).click();await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Cargar proyecto",exact:true}).click();
 await expect(page.getByRole("combobox",{name:"Grupo pista 1",exact:true})).toHaveValue("drums");await expect(page.getByRole("slider",{name:"Volumen grupo Batería",exact:true})).toHaveValue("-6");
});

test("live spectrum reads actual mix peaks and resets on stop",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("4");await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 const analyzer=page.getByRole("region",{name:"Analizador de mezcla PRO"}),left=analyzer.getByLabel("Pico master L",{exact:true});
 await expect(left).toHaveText("−∞ dBFS");await page.getByRole("button",{name:"Reproducir pistas",exact:true}).click();
 await expect.poll(async()=>Number.parseFloat(await left.textContent()??""),{timeout:5000}).toBeGreaterThan(-85);
 await expect(analyzer.getByRole("img",{name:"Espectro de frecuencia de la mezcla"})).toBeVisible();
 await page.getByRole("button",{name:"Detener pistas",exact:true}).click();await expect(left).toHaveText("−∞ dBFS");
 await page.getByRole("checkbox",{name:"Mostrar analizador PRO"}).uncheck();await expect(analyzer).toHaveCount(0);
});

test("parametric EQ curve changes with real band controls and survives project reload",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("1");await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await page.getByText("Ecualizador de pista 1",{exact:true}).click();
 const graph=page.getByRole("img",{name:"Curva de respuesta EQ pista 1",exact:true}),path=graph.locator("path"),flat=await path.getAttribute("d");
 await page.getByRole("spinbutton",{name:"Medios pista 1",exact:true}).fill("6");
 await page.getByRole("slider",{name:"Frecuencia Medios pista 1",exact:true}).fill("700");
 await page.getByRole("slider",{name:"Q Medios pista 1",exact:true}).fill("3");
 expect(await path.getAttribute("d")).not.toBe(flat);
 await page.getByRole("button",{name:"Preescuchar mezcla",exact:true}).click();await expect(page.locator(".mix-studio .editor-preview audio")).toBeVisible();
 await page.getByRole("button",{name:"Guardar proyecto",exact:true}).click();await expect(page.getByText("Proyecto guardado localmente.",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Cerrar mezclador",exact:true}).click();await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Cargar proyecto",exact:true}).click();
 await page.getByText("Ecualizador de pista 1",{exact:true}).click();await expect(page.getByRole("slider",{name:"Q Medios pista 1",exact:true})).toHaveValue("3");await expect(page.getByRole("spinbutton",{name:"Medios pista 1",exact:true})).toHaveValue("6");
});

test("live MIDI captures a keyboard performance and allows velocity editing",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("slider",{name:"Tempo del beat",exact:true}).fill("60");
 await page.getByRole("checkbox",{name:"Piano roll polifónico"}).check();
 const piano=page.getByRole("region",{name:"Piano virtual",exact:true});
 await piano.getByRole("button",{name:"Grabar MIDI en vivo",exact:true}).click();await page.keyboard.down("a");await page.waitForTimeout(300);await page.keyboard.up("a");
 const pressed=page.getByRole("button",{name:/^C4 paso \d+$/,pressed:true});await expect(pressed).toHaveCount(1);
 const step=Number((await pressed.getAttribute("aria-label"))?.split(" ").at(-1));
 await piano.getByRole("button",{name:"Detener grabación MIDI",exact:true}).click();
 await piano.getByRole("checkbox",{name:"Insertar notas en el paso seleccionado"}).check();
 await piano.getByRole("combobox",{name:"Paso de grabación"}).selectOption(String(step-1));
 const velocity=piano.getByRole("slider",{name:`Intensidad C4 paso ${step}`,exact:true});await expect(velocity).toHaveValue("102");await velocity.fill("42");await expect(velocity).toHaveValue("42");
 const length=piano.getByRole("slider",{name:`Duración C4 paso ${step}`,exact:true});await expect.poll(async()=>Number(await length.inputValue())).toBeGreaterThan(.25);await length.fill("3.25");await expect(length).toHaveValue("3.25");
 await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("1");await page.getByRole("button",{name:"Generar preview del beat",exact:true}).click();await expect(page.locator(".beat-sequencer audio")).toBeVisible();
});

test("guided workspace persists and performs a real balance and master preview",async({page})=>{
 await page.goto("/");
 const guide=page.getByRole("region",{name:"Modo de trabajo",exact:true});
 await guide.getByRole("button",{name:"Guiado",exact:true}).click();
 await guide.getByRole("button",{name:"Preparar grabación Dual PRO",exact:true}).click();
 await expect(page.getByRole("combobox",{name:"Modo de captura",exact:true})).toHaveValue("dual");
 await page.reload();await expect(guide.getByRole("button",{name:"Guiado",exact:true})).toHaveAttribute("aria-pressed","true");
 await guide.getByRole("button",{name:"Abrir producción guiada",exact:true}).click();
 const production=page.getByRole("region",{name:"Producción guiada",exact:true});
 await production.getByRole("button",{name:"Crear base musical",exact:true}).click();
 await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("1");await page.getByRole("button",{name:"Añadir beat al mezclador",exact:true}).click();
 await production.getByRole("button",{name:"Balance rápido de pistas",exact:true}).click();
 await expect(production.getByText(/1 pistas ajustadas/)).toBeVisible();
 await production.getByRole("button",{name:"Preescuchar master equilibrado",exact:true}).click();
 await expect(page.getByRole("combobox",{name:"Preset de masterización",exact:true})).toHaveValue("balanced");await expect(page.locator(".mix-studio .editor-preview audio")).toBeVisible();
 await expect(production.getByRole("button",{name:"Descargar mezcla revisada",exact:true})).toBeEnabled();
 await guide.getByRole("button",{name:"Profesional",exact:true}).click();await expect(production).toHaveCount(0);await expect(page.getByRole("button",{name:"Preescuchar mezcla",exact:true})).toBeVisible();
});

test("four new recorded instruments decode bundled audio and render a real beat offline",async({page})=>{
 test.setTimeout(90000);
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Compases del beat",exact:true}).selectOption("1");await page.getByRole("checkbox",{name:"Piano roll polifónico"}).check();
 await page.getByRole("button",{name:"C4 paso 1",exact:true}).click();
 const selection=page.getByRole("combobox",{name:"Instrumento grabado principal",exact:true});
 for(const id of ["guitar-electric","violin","saxophone","trumpet"]){
  await selection.selectOption(id);
  const response=await page.request.get(`/instruments/${id}/C4.mp3`);expect(response.ok()).toBe(true);expect((await response.body()).length).toBeGreaterThan(10000);
  await page.getByRole("button",{name:"Generar preview del beat",exact:true}).click();await expect(page.locator(".beat-sequencer audio")).toBeVisible({timeout:20000});
  await expect.poll(()=>page.locator(".beat-sequencer audio").evaluate((a:HTMLAudioElement)=>a.duration)).toBeGreaterThan(0);
 }
});

test("melody variations are isolated by bar and can restore principal phrase",async({page})=>{
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("4");await page.getByRole("checkbox",{name:"Piano roll polifónico"}).check();
 const bar=page.getByRole("combobox",{name:"Compás melódico",exact:true}),c=page.getByRole("button",{name:"C4 paso 1",exact:true}),e=page.getByRole("button",{name:"E4 paso 1",exact:true});
 await c.click();await bar.selectOption("1");await expect(c).toHaveAttribute("aria-pressed","true");await c.click();await e.click();
 await bar.selectOption("0");await expect(c).toHaveAttribute("aria-pressed","true");await expect(e).toHaveAttribute("aria-pressed","false");
 await bar.selectOption("1");await expect(e).toHaveAttribute("aria-pressed","true");await expect(c).toHaveAttribute("aria-pressed","false");
 await bar.selectOption("2");await page.getByRole("button",{name:"Copiar compás anterior",exact:true}).click();await expect(e).toHaveAttribute("aria-pressed","true");
 await page.getByRole("button",{name:"Volver a frase principal",exact:true}).click();await expect(c).toHaveAttribute("aria-pressed","true");await expect(e).toHaveAttribute("aria-pressed","false");
 await page.getByRole("button",{name:"Generar preview del beat",exact:true}).click();await expect(page.locator(".beat-sequencer audio")).toBeVisible();
});

test("AI producer previews a validated plan before replacing the editable pattern",async({page})=>{
 await page.route("**/api/producer",async route=>{expect(route.request().postDataJSON()).toEqual({idea:"Una canción romántica con guitarra y saxofón",model:"qwen2.5:3b"});await route.fulfill({json:{plan:{genre:"reggaeton",mood:"romantic",root:9,bpm:94,instrument:"guitar",layer:"saxophone",drumKit:"808",humanize:35,fullSong:false,explanation:"Base suave."}}});});
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 const producer=page.getByRole("region",{name:"ZK AI Producer",exact:true});
 await producer.getByRole("checkbox",{name:"Activar productor con Ollama local"}).check();
 await producer.getByRole("textbox",{name:"Idea de producción"}).fill("Una canción romántica con guitarra y saxofón");
 await producer.getByRole("button",{name:"Proponer producción con IA",exact:true}).click();
 await expect(producer.getByText("Base suave.",{exact:true})).toBeVisible();
 await expect(page.getByRole("slider",{name:"Tempo del beat",exact:true})).toHaveValue("140");
 page.once("dialog",d=>d.accept());await producer.getByRole("button",{name:"Aplicar propuesta musical",exact:true}).click();
 await expect(page.getByRole("slider",{name:"Tempo del beat",exact:true})).toHaveValue("94");await expect(page.getByRole("combobox",{name:"Instrumento grabado principal"})).toHaveValue("guitar");await expect(page.getByRole("combobox",{name:"Instrumento de capa"})).toHaveValue("saxophone");
 await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("1");
 await page.getByRole("button",{name:"Generar preview del beat",exact:true}).click();await expect(page.locator(".beat-sequencer audio")).toBeVisible({timeout:20000});
});

test("voice-first producer creates a mastered editable project from an uploaded vocal tone",async({page})=>{
 test.setTimeout(120000);
 const sr=48000,n=sr*3,wav=Buffer.alloc(44+n*2);wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(sr,24);wav.writeUInt32LE(sr*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(n*2,40);
 for(let i=0;i<n;i++){const f=i<sr?261.625:i<2*sr?329.628:349.228;wav.writeInt16LE(Math.round(7000*Math.sin(2*Math.PI*f*i/sr)*Math.min(1,i/480,(n-i-1)/480)),44+i*2);}
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();
 await page.getByRole("textbox",{name:"Nombre del proyecto",exact:true}).fill("Prueba");
 await page.getByLabel("Subir voz para producir",{exact:true}).setInputFiles({name:"voz-prueba.wav",mimeType:"audio/wav",buffer:wav});
 await page.getByRole("button",{name:"Producir canción desde mi voz",exact:true}).click();
 const result=page.getByRole("region",{name:"Resultado de producción automática",exact:true});await expect(result.getByRole("status")).toHaveText(/Canción producida y proyecto guardado/,{timeout:90000});
 await expect(page.getByRole("textbox",{name:"Nombre pista 1",exact:true})).toHaveValue("Voz · afinada y limpia");await expect(page.getByRole("textbox",{name:"Nombre pista 2",exact:true})).toHaveValue("Instrumental · reggaeton");
 await expect(page.getByRole("combobox",{name:"Preset de masterización",exact:true})).toHaveValue("balanced");await expect(page.locator(".mix-studio .editor-preview audio")).toBeVisible();await expect(result.getByRole("button",{name:"Descargar canción WAV",exact:true})).toBeEnabled();
});

function producerTestWav(freq:number,seconds=2){const sr=48000,n=sr*seconds,wav=Buffer.alloc(44+n*2);wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(sr,24);wav.writeUInt32LE(sr*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)wav.writeInt16LE(Math.round(6500*Math.sin(2*Math.PI*freq*i/sr)*Math.min(1,i/480,(n-i-1)/480)),44+i*2);return wav;}
test("automatic instrumental mode creates a mastered project without voice input",async({page})=>{
 test.setTimeout(90000);await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("combobox",{name:"Modo de producción automática"}).selectOption("instrumental");await page.getByRole("combobox",{name:"Duración instrumental automática"}).selectOption("15");
 await page.getByRole("textbox",{name:"Tema de producción",exact:true}).fill("Una noche que no quiero olvidar");
 await page.getByRole("button",{name:"Sugerir letra para esta pista",exact:true}).click();
 const lyrics=page.getByRole("textbox",{name:"Letra de la producción",exact:true});await expect(lyrics).toHaveValue(/Una noche que no quiero olvidar/);
 await lyrics.fill("[Coro]\nEscucha mi corazón");await expect(page.getByRole("button",{name:"canción",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Generar instrumental automática",exact:true}).click();
 const result=page.getByRole("region",{name:"Resultado de producción automática",exact:true});await expect(result.getByRole("status")).toHaveText(/Canción producida y proyecto guardado.*0 voces/,{timeout:60000});await expect(page.getByRole("textbox",{name:"Nombre pista 1",exact:true})).toHaveValue("Instrumental · reggaeton");await expect(result.getByRole("button",{name:"Descargar canción WAV"})).toBeEnabled();
 const saved=page.getByRole("textbox",{name:"Letra del proyecto guardado",exact:true});await expect(saved).toHaveValue("[Coro]\nEscucha mi corazón");
 await page.getByRole("button",{name:"Cargar proyecto",exact:true}).click();await expect(saved).toHaveValue("[Coro]\nEscucha mi corazón");
});
test("multiple vocal files and uploaded backing produce independent tracks",async({page})=>{
 test.setTimeout(90000);await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("combobox",{name:"Modo de producción automática"}).selectOption("existing");
 await page.getByLabel("Subir voz para producir",{exact:true}).setInputFiles([{name:"cantante-a.wav",mimeType:"audio/wav",buffer:producerTestWav(220)},{name:"cantante-b.wav",mimeType:"audio/wav",buffer:producerTestWav(261.626)}]);
 await page.getByLabel("Subir instrumental para producir",{exact:true}).setInputFiles({name:"base.wav",mimeType:"audio/wav",buffer:producerTestWav(110,4)});
 await page.getByLabel("Inicio voz 2",{exact:true}).fill("1");await page.getByRole("combobox",{name:"Rol voz 2",exact:true}).selectOption("lead");
 await page.getByRole("button",{name:"Producir con mi instrumental",exact:true}).click();
 const result=page.getByRole("region",{name:"Resultado de producción automática",exact:true});await expect(result.getByRole("status")).toHaveText(/Canción producida y proyecto guardado.*2 voces/,{timeout:60000});await expect(page.getByRole("textbox",{name:"Nombre pista 1",exact:true})).toHaveValue("Voz principal · cantante-a.wav");await expect(page.getByRole("textbox",{name:"Nombre pista 2",exact:true})).toHaveValue("Voz principal · cantante-b.wav");await expect(page.getByRole("textbox",{name:"Nombre pista 3",exact:true})).toHaveValue("Instrumental · reggaeton");await expect(result.getByRole("button",{name:"Descargar canción WAV"})).toBeEnabled();
});

test("chanteo rhythmic input estimates the beat tempo and applies selected urban master",async({page})=>{
 test.setTimeout(120000);
 const sr=48000,n=sr*8,wav=producerTestWav(220,8);
 for(let i=0;i<n;i++){const t=i/sr-.12,phase=t%.3125;const value=t>=0&&phase<.075?Math.round(8000*Math.sin(2*Math.PI*220*i/sr)*Math.min(1,phase/.009)):0;wav.writeInt16LE(value,44+i*2);}
 await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();
 await page.getByLabel("Subir voz para producir",{exact:true}).setInputFiles({name:"chanteo.wav",mimeType:"audio/wav",buffer:wav});
 await page.getByRole("combobox",{name:"Tipo de interpretación vocal"}).selectOption("rap");await page.getByRole("combobox",{name:"Master automático"}).selectOption("loud");
 await page.getByRole("checkbox",{name:"Crear doble estéreo de la primera voz principal"}).check();await page.getByRole("slider",{name:"Reducción instrumental durante la voz"}).fill("4");
 await expect(page.getByRole("checkbox",{name:"Ajustar ritmo a la voz"})).toBeChecked();
 await page.getByRole("button",{name:"Producir canción desde mi voz",exact:true}).click();
 const result=page.getByRole("region",{name:"Resultado de producción automática",exact:true});await expect(result.getByRole("status")).toHaveText(/Canción producida y proyecto guardado.*96 BPM estimados.*Flow:.*Acordes:.*master /,{timeout:90000});
 await expect(page.getByRole("combobox",{name:"Preset de masterización"})).toHaveValue("loud");await expect(result.getByRole("button",{name:"Descargar canción WAV"})).toBeEnabled();
 await expect(page.getByRole("textbox",{name:"Nombre pista 3",exact:true})).toHaveValue("Doble vocal · estéreo");await expect(result.getByRole("status")).toHaveText(/espacio vocal .*doble estéreo/);
});

test("long automatic instrumental renders more than the previous sixty-second ceiling",async({page})=>{
 test.setTimeout(240000);await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("combobox",{name:"Modo de producción automática"}).selectOption("instrumental");await page.getByRole("combobox",{name:"Duración instrumental automática"}).selectOption("90");await page.getByRole("button",{name:"Generar instrumental automática",exact:true}).click();
 await expect(page.getByRole("region",{name:"Resultado de producción automática"}).getByRole("status")).toHaveText(/Canción producida y proyecto guardado/,{timeout:210000});const audio=page.locator(".mix-studio .editor-preview audio");await expect.poll(()=>audio.evaluate((el:HTMLAudioElement)=>el.duration),{timeout:30000}).toBeGreaterThanOrEqual(90);
});

test("automatic melodic harmony adds a separate pitched vocal track",async({page})=>{
 test.setTimeout(120000);await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();
 await page.getByLabel("Subir voz para producir",{exact:true}).setInputFiles({name:"melodia.wav",mimeType:"audio/wav",buffer:producerTestWav(261.625565,3)});
 await page.getByRole("combobox",{name:"Tonalidad de producción vocal"}).selectOption("0:major");
 await page.getByRole("combobox",{name:"Armonía vocal automática"}).selectOption("upper");
 await page.getByRole("button",{name:"Producir canción desde mi voz",exact:true}).click();
 await expect(page.getByRole("region",{name:"Resultado de producción automática"}).getByRole("status")).toHaveText(/Canción producida y proyecto guardado.*armonía [1-9][0-9]* notas/,{timeout:90000});
 await expect(page.getByRole("textbox",{name:"Nombre pista 3",exact:true})).toHaveValue("Armonía vocal · superior");
});

test("local mix command proposes a bounded vocal adjustment before changing the project",async({page})=>{
 test.setTimeout(120000);await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();
 await page.getByLabel("Subir voz para producir",{exact:true}).setInputFiles({name:"voz.wav",mimeType:"audio/wav",buffer:producerTestWav(261.625565,2)});
 await page.getByRole("combobox",{name:"Tonalidad de producción vocal"}).selectOption("0:major");await page.getByRole("button",{name:"Producir canción desde mi voz",exact:true}).click();
 await expect(page.getByRole("region",{name:"Resultado de producción automática"}).getByRole("status")).toHaveText(/Canción producida y proyecto guardado/,{timeout:90000});
 const panel=page.getByRole("region",{name:"Asistente de mezcla por instrucciones"});
 await panel.getByRole("button",{name:"Sube la voz 2 dB",exact:true}).click();await expect(panel.getByText("Ajuste local · 1 pistas")).toBeVisible();await expect(panel.getByRole("button",{name:"Aplicar cambio musical"})).toBeEnabled();
 await panel.getByRole("button",{name:"Aplicar cambio musical"}).click();await expect(panel.getByRole("status")).toHaveText(/Ajuste aplicado/);
 await panel.getByRole("button",{name:"Bajo más potente",exact:true}).click();await expect(panel.getByRole("alert")).toHaveText(/No hay una pista de bajo independiente/);
});

test("Neural Composer applies actual model notes as four independent editable bars",async({page})=>{const score={scale:"minor",bars:[0,1,2,3].map(i=>[{step:0,degree:i,length:3,velocity:95},{step:8,degree:4,length:4,velocity:80}])};await page.route("**/api/producer",async route=>{expect(route.request().postDataJSON().compose).toBe(true);await route.fulfill({json:{plan:{genre:"reggaeton",mood:"dark",root:9,bpm:94,instrument:"guitar",layer:null,drumKit:"808",humanize:20,fullSong:false,explanation:"Motivo original.",score}}});});await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();const panel=page.getByRole("region",{name:"ZK AI Producer"});await panel.getByRole("checkbox",{name:"Activar productor con Ollama local"}).check();await panel.getByRole("textbox",{name:"Idea de producción"}).fill("Motivo oscuro");await panel.getByRole("checkbox",{name:"Componer cuatro compases con IA"}).check();await panel.getByRole("button",{name:"Proponer producción con IA"}).click();await expect(panel.getByText("Motivo original.")).toBeVisible();page.once("dialog",d=>d.accept());await panel.getByRole("button",{name:"Aplicar propuesta musical"}).click();await expect(page.getByRole("combobox",{name:"Compases del beat"})).toHaveValue("4");await page.getByRole("combobox",{name:"Compás melódico"}).selectOption("2");await expect(page.getByText("Variación independiente",{exact:true})).toBeVisible();await page.getByRole("button",{name:"Generar preview del beat",exact:true}).click();await expect(page.locator(".beat-sequencer audio")).toBeVisible({timeout:30000});});

test("factory multilayer piano and steel guitar load locally and render together",async({page})=>{test.setTimeout(120000);const assets=new Set<string>();page.on("response",r=>{const u=new URL(r.url());if(r.ok()&&u.pathname.includes("/instruments/factory/")&&u.pathname.endsWith(".ogg"))assets.add(u.pathname);});await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();await page.getByRole("checkbox",{name:"Piano roll polifónico"}).check();await page.getByRole("combobox",{name:"Instrumento grabado principal"}).selectOption("piano");await page.getByRole("combobox",{name:"Instrumento de capa"}).selectOption("guitar");await page.getByRole("button",{name:"C4 paso 1",exact:true}).click();await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("1");await page.getByRole("button",{name:"Generar preview del beat",exact:true}).click();await expect(page.locator(".beat-sequencer audio")).toBeVisible({timeout:90000});expect([...assets].filter(x=>x.includes("/factory/piano/"))).toHaveLength(24);expect([...assets].filter(x=>x.includes("/factory/guitar/"))).toHaveLength(18);});

test("Neural Composer PRO applies a sixteen-bar arrangement with independent bass and melody",async({page})=>{const score={scale:"minor",bars:[0,1,2,3].map(i=>[{step:0,degree:i,length:3,velocity:95},{step:8,degree:4,length:4,velocity:80}])},song={chorus:{scale:"minor",bars:score.bars.map(bar=>bar.map(n=>({...n,degree:n.degree+2})))},verseRoots:[0,5,3,4],chorusRoots:[0,3,5,4]};await page.route("**/api/producer",async route=>{expect(route.request().postDataJSON().composeSong).toBe(true);await route.fulfill({json:{plan:{genre:"reggaeton",mood:"dark",root:9,bpm:120,instrument:"guitar",layer:null,drumKit:"808",humanize:20,fullSong:true,explanation:"Arreglo original.",score,song}}});});await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();const panel=page.getByRole("region",{name:"ZK AI Producer"});await panel.getByRole("checkbox",{name:"Activar productor con Ollama local"}).check();await panel.getByRole("textbox",{name:"Idea de producción"}).fill("Verso y coro");await panel.getByRole("checkbox",{name:"Componer cuatro compases con IA"}).check();await panel.getByRole("checkbox",{name:"Componer arreglo de 16 compases"}).check();await panel.getByRole("button",{name:"Proponer producción con IA"}).click();await expect(panel.getByText("Arreglo original.")).toBeVisible();page.once("dialog",d=>d.accept());await panel.getByRole("button",{name:"Aplicar propuesta musical"}).click();await expect(page.getByRole("combobox",{name:"Compases del beat"})).toHaveValue("16");await page.getByRole("combobox",{name:"Compás melódico"}).selectOption("3");await expect(page.getByText("Bajo del compás de edición 4")).toBeVisible();await page.getByRole("combobox",{name:"Nota bajo paso 1",exact:true}).selectOption("48");await expect(page.getByRole("combobox",{name:"Nota bajo paso 1",exact:true})).toHaveValue("48");await page.getByRole("combobox",{name:"Compás melódico"}).selectOption("2");await expect(page.getByRole("combobox",{name:"Nota bajo paso 1",exact:true})).toHaveValue("45");await page.getByRole("combobox",{name:"Compás melódico"}).selectOption("15");await expect(page.getByText("Variación independiente",{exact:true})).toBeVisible();});

test("harmony part can render independently, change its instrument and mute a chord",async({page})=>{await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();const h=page.getByRole("region",{name:"ZK Harmonic Intelligence"});await h.getByRole("checkbox",{name:"Activar armonía independiente"}).check();await h.getByRole("combobox",{name:"Instrumento de armonía"}).selectOption("piano");await h.getByRole("combobox",{name:"Nota de acorde 2"}).selectOption("51");await expect(h.getByText("Compás 1 · C3 – D♯3 – G3")).toBeVisible();await page.getByRole("combobox",{name:"Compases del beat"}).selectOption("1");await page.getByRole("button",{name:"Generar preview del beat",exact:true}).click();await expect(page.locator(".beat-sequencer audio")).toBeVisible({timeout:60000});await h.getByRole("button",{name:"Silenciar acorde"}).click();await expect(h.getByText("Compás 1 · Silencio")).toBeVisible();});

test("protected integrated neural voice completes automatic production without external service",async({page})=>{test.setTimeout(120000);const sr=48000,wav=producerTestWav(220,3);let seed=21;for(let i=0;i<3*sr;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const noise=(seed/2147483648-1)*180,voice=i>=sr&&i<2*sr?6000*Math.sin(2*Math.PI*220*i/sr):0;wav.writeInt16LE(Math.round(voice+noise),44+i*2);}await page.route("**/api/neural-voice",route=>route.abort());await page.goto("/");await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();await page.getByLabel("Subir voz para producir",{exact:true}).setInputFiles({name:"voz-con-ruido.wav",mimeType:"audio/wav",buffer:wav});await page.getByRole("combobox",{name:"Tipo de interpretación vocal"}).selectOption("rap");await page.getByRole("checkbox",{name:"Limpieza neuronal automática",exact:true}).check();await page.getByRole("button",{name:"Producir canción desde mi voz",exact:true}).click();const result=page.getByRole("region",{name:"Resultado de producción automática",exact:true});await expect(result.getByRole("status")).toHaveText(/Canción producida y proyecto guardado.*Neural Voice: [01]\/1 voces aceptadas.*Vocal FX: 1 perfiles editables/,{timeout:90000});await expect(result.getByRole("status")).not.toContainText("motor no disponible");await expect(result.getByRole("button",{name:"Descargar canción WAV"})).toBeEnabled();});
