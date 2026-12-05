import {test,expect} from "@playwright/test";
test("compact mobile viewport supports the recording and mixer controls",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto("/");
 await expect(page.getByRole("button",{name:"Grabar",exact:true})).toBeEnabled();
 await page.getByRole("button",{name:"Abrir mezclador multipista",exact:true}).click();
 await expect(page.getByRole("heading",{name:"Mezclador multipista",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Abrir Beat Lab",exact:true}).click();
 await expect(page.getByRole("button",{name:"Kick paso 1",exact:true})).toBeVisible();
 const widths=await page.evaluate(()=>({screen:innerWidth,document:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll("body *")].filter(e=>{const r=e.getBoundingClientRect();return r.right>innerWidth+2&&!e.closest(".beat-grid-scroll");}).slice(0,20).map(e=>({tag:e.tagName,class:e.className,right:e.getBoundingClientRect().right}))}));
 expect(widths.document,JSON.stringify(widths.overflow)).toBeLessThanOrEqual(widths.screen+2);
 expect(errors).toEqual([]);
});
