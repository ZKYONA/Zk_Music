import {checkMcp} from "./check-mcp.mjs";
import {copyFile,mkdir,readFile,writeFile,stat} from "node:fs/promises";
import {dirname,resolve} from "node:path";
import {createHash} from "node:crypto";
if(process.platform!=="win32"||process.arch!=="x64")throw new Error("Este paquete requiere un runner Windows x64.");
const root=resolve(process.argv[2]??"portable-windows"),runtime=resolve(root,"runtime");
await stat(resolve(root,"dist/index.html"));await stat(resolve(root,"scripts/serve-studio.mjs"));
await mkdir(runtime,{recursive:true});
await copyFile(process.execPath,resolve(runtime,"node.exe"));
// Node's official binary distribution includes the license and third-party notices.
await copyFile(resolve(dirname(process.execPath),"LICENSE"),resolve(runtime,"LICENSE.txt"));
const nodeHash=createHash("sha256").update(await readFile(resolve(runtime,"node.exe"))).digest("hex");
await writeFile(resolve(runtime,"VERSION.txt"),`Node.js ${process.version} win-x64\nSHA-256 node.exe: ${nodeHash}\n`);
await writeFile(resolve(root,"Iniciar ZK Music.cmd"),'@echo off\r\ncd /d "%~dp0"\r\nif not exist "runtime\\node.exe" (\r\n  echo El paquete esta incompleto. Extrae todos los archivos.\r\n  pause\r\n  exit /b 1\r\n)\r\necho Abre http://127.0.0.1:4173/ en Chrome o Edge.\r\n"runtime\\node.exe" scripts\\serve-studio.mjs\r\npause\r\n');
await writeFile(resolve(root,"LEEME.txt"),"ZK MUSIC - Windows x64 portable\n\nExtrae el ZIP completo. Ejecuta Iniciar ZK Music.cmd y abre http://127.0.0.1:4173/ en Chrome o Edge.\nNo necesitas instalar Node.js ni ejecutar npm install. El motor incluido se distribuye con su licencia en runtime/LICENSE.txt.\nNo requiere Internet para usar el estudio. Requiere un navegador compatible instalado.\nMantén abierta la ventana de servidor; Ctrl+C para cerrarla. Conserva el mismo puerto y perfil para acceder a tus proyectos. Exporta .zkmix como respaldo.\nEste paquete no es un instalador firmado ni una aplicación nativa; el navegador sigue ejecutando el estudio.\n");

await writeFile(resolve(root,"Iniciar ZK Music con IA.cmd"),'@echo off\r\ncd /d "%~dp0"\r\necho Ollama debe estar instalado y activo. Solo texto local.\r\n"runtime\\node.exe" scripts\\serve-studio.mjs --enable-local-ai\r\npause\r\n');

checkMcp(resolve(runtime,"node.exe"),resolve(root,"scripts/zk-mcp.mjs"));
