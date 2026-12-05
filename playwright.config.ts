import {resolve} from "node:path";
import { defineConfig } from "@playwright/test";

const portable=process.env.ZK_PORTABLE_ROOT;
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    browserName: "chromium",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    baseURL: "http://127.0.0.1:4173",
    permissions: ["microphone"],
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  },
  webServer: {
    command: portable ? '"runtime\\\\node.exe" scripts/serve-studio.mjs --port=4173' : "node scripts/serve-studio.mjs --port=4173",
    ...(portable?{cwd:resolve(portable)}:{}),
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
