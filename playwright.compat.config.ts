import {defineConfig} from "@playwright/test";
export default defineConfig({
 testDir:"./tests/compat",
 timeout:45_000,
 workers:1,
 reporter:"list",
 outputDir:"test-results/compat",
 use:{baseURL:"http://127.0.0.1:4174",trace:"retain-on-failure",screenshot:"only-on-failure"},
 projects:[{name:"firefox",use:{browserName:"firefox"}},{name:"webkit",use:{browserName:"webkit"}}],
 webServer:{command:"node scripts/serve-studio.mjs --port=4174",url:"http://127.0.0.1:4174",reuseExistingServer:false,timeout:30_000}
});
