import {test} from "node:test";import assert from "node:assert/strict";
import {storeZip,crc32} from "../src/audio/zk-next/zipStore.ts";
test("ZIP STORE contains valid checksums, UTF-8 names and central offsets",async()=>{
 const encoder=new TextEncoder(),bytes=encoder.encode("123456789");assert.equal(crc32(bytes),0xcbf43926);
 const blob=await storeZip([{name:"01-voz.wav",blob:new Blob([bytes])},{name:"02-batería.wav",blob:new Blob(["test"])}]);
 const buffer=await blob.arrayBuffer(),v=new DataView(buffer),end=buffer.byteLength-22,decoder=new TextDecoder();
 assert.equal(v.getUint32(end,true),0x06054b50);assert.equal(v.getUint16(end+10,true),2);
 let dir=v.getUint32(end+16,true);
 for(const name of ["01-voz.wav","02-batería.wav"]){
  assert.equal(v.getUint32(dir,true),0x02014b50);const len=v.getUint16(dir+28,true),offset=v.getUint32(dir+42,true);
  assert.equal(decoder.decode(new Uint8Array(buffer,dir+46,len)),name);assert.equal(v.getUint32(offset,true),0x04034b50);assert.equal(v.getUint32(offset+14,true),v.getUint32(dir+16,true));
  const size=v.getUint32(dir+24,true),start=offset+30+v.getUint16(offset+26,true);
  assert.equal(crc32(new Uint8Array(buffer,start,size)),v.getUint32(dir+16,true));dir+=46+len;
 }
 assert.equal(dir,end);
});
test("unsafe and duplicate ZIP paths are rejected",async()=>{
 const blob=new Blob(["x"]);await assert.rejects(()=>storeZip([{name:"../x",blob}]));await assert.rejects(()=>storeZip([{name:"a",blob},{name:"a",blob}]));
});
