import {test} from "node:test";import assert from "node:assert/strict";import {draftLyrics,rhymeIdeas} from "../src/creative/lyrics.ts";import {validateLyricRequest,createLyricHandler} from "../scripts/local-ai.mjs";import {createServer} from "node:http";
test("offline draft includes the chosen idea and editable structure",()=>{const a=draftLyrics("seguir luchando","Trap","Superación",0);assert.match(a,/seguir luchando/);assert.match(a,/\[Coro\]/);assert.notEqual(a,draftLyrics("seguir luchando","Trap","Superación",1));assert.ok(rhymeIdeas("corazón").includes("canción"));assert.deepEqual(rhymeIdeas(""),[]);assert.throws(()=>draftLyrics("","Trap","Superación",0));});
const payload={topic:"una canción",style:"Trap",mood:"Superación",model:"qwen2.5:3b",task:"generate",draft:""};
test("local lyrics handler requires opt-in, same-origin text and valid bounded model requests",async()=>{
 assert.throws(()=>validateLyricRequest({...payload,model:"cloud"}));assert.throws(()=>validateLyricRequest({...payload,audio:"base64"}));assert.throws(()=>validateLyricRequest({...payload,topic:"x".repeat(1201)}));
 let calls=0;const handler=createLyricHandler({enabled:true,generate:async input=>{calls++;assert.equal(input.topic,payload.topic);return "[Coro]\\nMi letra";}});
 const server=createServer((req,res)=>void handler(req,res,server.address().port));await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));const origin="http://127.0.0.1:"+server.address().port;
 const post=(body,headers={})=>fetch(origin,{method:"POST",headers:{Origin:origin,"Content-Type":"application/json",...headers},body:JSON.stringify(body)});
 try{assert.equal((await post(payload,{Origin:"https://other.example"})).status,403);assert.equal((await post({...payload,model:"other"})).status,400);assert.equal((await post({...payload,images:[]})).status,400);assert.equal(calls,0);const ok=await post(payload);assert.equal(ok.status,200);assert.match((await ok.json()).lyrics,/Mi letra/);assert.equal(calls,1);}finally{await new Promise(resolve=>server.close(resolve));}
});

import {LYRIC_STYLES,LYRIC_MOODS} from "../src/creative/lyrics.ts";
import {suggestWriting} from "../src/creative/songComposer.ts";
test("local drafts develop distinct verses and keep an intentional recurring chorus",()=>{
 const section=(text,name)=>text.split("\n\n").find(s=>s.startsWith("["+name+"]")).split("\n").slice(1);
 for(const style of LYRIC_STYLES)for(const mood of LYRIC_MOODS)for(let seed=0;seed<6;seed++){
  const text=draftLyrics("Una historia nueva",style,mood,seed),v1=section(text,"Verso 1"),v2=section(text,"Verso 2");
  assert.ok(v2.every(line=>!v1.includes(line)));assert.deepEqual(section(text,"Coro"),section(text,"Coro final"));
  assert.equal(text,draftLyrics("Una historia nueva",style,mood,seed));
 }
 assert.notEqual(draftLyrics("Una historia nueva","Trap","Superación",0),draftLyrics("Una historia nueva","Reggaetón","Superación",0));
 assert.equal(new Set(Array.from({length:6},(_,i)=>draftLyrics("Una historia nueva","Trap","Superación",i))).size,6);
});
test("writing suggestions use Spanish prosody for syllables and exclude already written lines",()=>{
 const r=suggestWriting("Mi canción","trap","dark","Una historia",0);assert.equal(r.syllables,3);assert.ok(r.rhymes.includes("corazón"));assert.ok(!r.lines.includes("Mi canción"));
});
test("optional local model meter settings are validated and legacy requests still work",()=>{
 const values={bpm:98,barsPerLine:2,delivery:"rap"};
 assert.deepEqual(validateLyricRequest({...payload,...values}),{...payload,...values});
 for(const bad of [{bpm:0},{bpm:99.5},{barsPerLine:3},{delivery:"other"}])assert.throws(()=>validateLyricRequest({...payload,...bad}));
 assert.deepEqual(validateLyricRequest(payload),payload);
});
