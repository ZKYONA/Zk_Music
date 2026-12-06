// Minimal ZIP32 STORE writer: no external dependency, no compression or executable paths.
export interface ZipEntry {name:string;blob:Blob}
export const ZIP_LIMIT=128*1024*1024;
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
export function crc32(bytes:Uint8Array):number{let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
export async function storeZip(entries:readonly ZipEntry[]):Promise<Blob>{
 if(!entries.length||entries.length>64)throw new Error("Cantidad de archivos ZIP inválida.");
 const seen=new Set<string>(),encoder=new TextEncoder();
 const rows=entries.map(e=>{
  if(!e.name||e.name==="."||e.name===".."||/[\\/\x00-\x1f\x7f:]/.test(e.name)||seen.has(e.name))throw new Error("Nombre de archivo ZIP inválido.");
  seen.add(e.name);const name=encoder.encode(e.name);
  if(name.length>255)throw new Error("Nombre de archivo demasiado largo.");
  return {...e,bytes:name};
 });
 if(rows.reduce((sum,e)=>sum+e.blob.size+76+2*e.bytes.length,22)>ZIP_LIMIT)throw new Error("El paquete supera 128 MiB. Exporta las pistas por separado.");
 const parts:BlobPart[]=[],central:BlobPart[]=[];let offset=0,centralSize=0;
 for(const e of rows){
  const size=e.blob.size,crc=crc32(new Uint8Array(await e.blob.arrayBuffer()));
  const local=new ArrayBuffer(30+e.bytes.length),l=new DataView(local);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x0800,true);l.setUint16(12,33,true);
  l.setUint32(14,crc,true);l.setUint32(18,size,true);l.setUint32(22,size,true);l.setUint16(26,e.bytes.length,true);new Uint8Array(local,30).set(e.bytes);
  const dir=new ArrayBuffer(46+e.bytes.length),d=new DataView(dir);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x0800,true);d.setUint16(14,33,true);
  d.setUint32(16,crc,true);d.setUint32(20,size,true);d.setUint32(24,size,true);d.setUint16(28,e.bytes.length,true);d.setUint32(42,offset,true);new Uint8Array(dir,46).set(e.bytes);
  parts.push(local,e.blob);central.push(dir);offset+=local.byteLength+size;centralSize+=dir.byteLength;
 }
 const end=new ArrayBuffer(22),v=new DataView(end);v.setUint32(0,0x06054b50,true);v.setUint16(8,rows.length,true);v.setUint16(10,rows.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
 return new Blob([...parts,...central,end],{type:"application/zip"});
}
