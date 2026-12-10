import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../src/audio/zk-next/pcm.worklet.js',import.meta.url),'utf8');
function setup(channels,maxFrames) {
 let Processor;const messages=[];
 class AudioWorkletProcessor { constructor(){this.port={onmessage:null,postMessage(data,transfer=[]){messages.push(structuredClone(data,{transfer}));}};}}
 vm.runInNewContext(source,{AudioWorkletProcessor,Float32Array,registerProcessor(name,C){assert.equal(name,'zk-pcm-capture-v1');Processor=C;}});
 return {messages,worklet:new Processor({processorOptions:{channels,maxFrames}})};
}
test('worklet emits partial block and finalizes exactly at frame limit',()=>{
 const {messages,worklet}=setup(2,3);
 assert.equal(worklet.process([[Float32Array.of(.1,.2,.3,.4),Float32Array.of(.5,.6,.7,.8)]]),false);
 assert.equal(messages.length,2);assert.deepEqual(Array.from(messages[0].channels[0]),Array.from(Float32Array.of(.1,.2,.3)));
 assert.deepEqual(Array.from(messages[0].channels[1]),Array.from(Float32Array.of(.5,.6,.7)));
 assert.equal(messages[1].frames,3);
 worklet.port.onmessage({data:'stop'});assert.equal(messages.length,2);
});
test('worklet transfers a complete block then flushes on stop',()=>{
 const {messages,worklet}=setup(1,10000);const block=Float32Array.from({length:4096},(_,i)=>i/4096);
 assert.equal(worklet.process([[block]]),true);assert.equal(messages[0].channels[0].length,4096);
 worklet.process([[Float32Array.of(.25,.5)]]);worklet.port.onmessage({data:'stop'});
 assert.equal(messages[1].channels[0].length,2);assert.equal(messages[2].frames,4098);assert.equal(worklet.process([[block]]),false);
});
test('empty input does not manufacture recorded samples',()=>{const {messages,worklet}=setup(1,128);worklet.process([[]]);worklet.port.onmessage({data:'stop'});assert.equal(messages.length,1);assert.equal(messages[0].frames,0);});
