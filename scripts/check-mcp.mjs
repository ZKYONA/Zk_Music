import {execFileSync} from "node:child_process";
export function checkMcp(node,script){
 const input=[{jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"packaging-test",version:"1.0.0"}}},{jsonrpc:"2.0",method:"notifications/initialized"},{jsonrpc:"2.0",id:2,method:"tools/list"},{jsonrpc:"2.0",id:3,method:"tools/call",params:{name:"studio_info",arguments:{}}}].map(x=>JSON.stringify(x)).join("\n")+"\n";
 const rows=execFileSync(node,[script],{input,encoding:"utf8",timeout:15000,maxBuffer:1024*1024}).trim().split(/\r?\n/).map(x=>JSON.parse(x));
 if(rows.length!==3||rows[0].result?.protocolVersion!=="2025-11-25"||rows[1].result?.tools?.length!==3||JSON.parse(rows[2].result?.content?.[0]?.text??"{}").name!=="ZK Music")throw new Error("MCP portable no supera la prueba stdio.");
}
