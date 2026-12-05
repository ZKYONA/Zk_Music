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
  await expect(page.getByRole("heading",{name:"Tu estudio, sin el laberinto."})).toBeVisible();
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
 await page.getByRole("button",{name:"Guardar copia WAV",exact:true}).click();
 await expect(page.getByText("Copia editada guardada localmente.")).toBeVisible();
 await expect(page.getByRole("button",{name:"WAV",exact:true})).toHaveCount(2);
 await page.reload();
 await expect(page.getByRole("button",{name:"WAV",exact:true})).toHaveCount(2);
});
