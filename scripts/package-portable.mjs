import {checkMcp} from "./check-mcp.mjs";
import {cp,mkdir,rm,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {execFileSync} from "node:child_process";
const destination=resolve("portable");
await rm(destination,{recursive:true,force:true});await mkdir(resolve(destination,"scripts"),{recursive:true});
await cp("dist",resolve(destination,"dist"),{recursive:true});
await cp("scripts/serve-studio.mjs",resolve(destination,"scripts/serve-studio.mjs"));
await cp("scripts/local-ai.mjs",resolve(destination,"scripts/local-ai.mjs"));
await cp("scripts/neural-voice.mjs",resolve(destination,"scripts/neural-voice.mjs"));
await writeFile(resolve(destination,"Iniciar ZK Music.cmd"),'@echo off\r\ncd /d "%~dp0"\r\nwhere node >nul 2>nul\r\nif errorlevel 1 (\r\n  echo Instala Node.js 22 o posterior desde https://nodejs.org/\r\n  pause\r\n  exit /b 1\r\n)\r\necho Abre http://127.0.0.1:4173/ en Chrome o Edge.\r\nnode scripts\\serve-studio.mjs\r\npause\r\n');
await writeFile(resolve(destination,"LEEME.txt"),"ZK MUSIC - paquete web local\n\nRequiere Node.js 22 o posterior. No requiere npm install ni Internet para ejecutar.\nEn Windows: ejecuta Iniciar ZK Music.cmd y abre http://127.0.0.1:4173/ en el navegador.\nEn macOS/Linux: node scripts/serve-studio.mjs\nMantén la ventana de servidor abierta. Ctrl+C para detener.\nLa instalación PWA es opcional, desde Chrome/Edge. No es un EXE ni APK firmado.\nConserva el mismo puerto y perfil de navegador para acceder a los proyectos locales. Exporta respaldos .zkmix.\n");

await writeFile(resolve(destination,"Iniciar ZK Music con IA.cmd"),'@echo off\r\ncd /d "%~dp0"\r\necho Ollama debe estar instalado y activo. Solo texto local.\r\nnode scripts\\serve-studio.mjs --enable-local-ai\r\npause\r\n');

await cp("scripts/zk-mcp.mjs",resolve(destination,"scripts/zk-mcp.mjs"));
const mcpEngine=resolve(destination,"scripts/mcp-engine");
execFileSync(process.execPath,["node_modules/typescript/bin/tsc","--strict","--skipLibCheck","--target","ES2022","--module","ESNext","--moduleResolution","Bundler","--rewriteRelativeImportExtensions","--rootDir","src","--outDir",mcpEngine,"src/audio/zk-next/sequencer.ts","src/audio/zk-next/beatAssistant.ts","src/audio/zk-next/studioLimits.ts"],{stdio:"inherit"});
await writeFile(resolve(mcpEngine,"package.json"),JSON.stringify({type:"module"}));
await writeFile(resolve(destination,"MCP-Configuracion.txt"),"ZK Music MCP (stdio, handshake 2025-11-25)\nConfigura un cliente MCP local con command = ruta absoluta a runtime/node.exe (Windows standalone), args = [ruta absoluta a scripts/zk-mcp.mjs]. En otros sistemas utiliza Node 22.\nHerramientas: studio_info, create_beat, save_custom_pattern. Archivos en MCP-Exports. Importa el archivo .zkbeat en Beat Lab. No controla la sesion en vivo ni microfono. El cliente IA y sus costos se gestionan por separado.\n");

await cp("scripts/check-mcp.mjs",resolve(destination,"scripts/check-mcp.mjs"));
checkMcp(process.execPath,resolve(destination,"scripts/zk-mcp.mjs"));
