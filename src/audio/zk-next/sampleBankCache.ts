/** A byte-budgeted LRU of immutable decoded resources.
 * Concurrent requests share in-flight work; failed loads can be retried.
 * Eviction drops only the cache reference, never an active caller's data. */
export class SampleBankCache<K,V>{
 private ready=new Map<K,{value:V;bytes:number}>();
 private pending=new Map<K,Promise<V>>();
 private used=0;
 private readonly budget:number;
 private readonly measure:(value:V)=>number;
 constructor(budget:number,measure:(value:V)=>number){
  this.budget=budget;this.measure=measure;
  if(!Number.isSafeInteger(budget)||budget<0)throw Error("Presupuesto de muestras inválido.");
 }
 get bytes(){return this.used;}
 get size(){return this.ready.size;}
 get(key:K,load:()=>Promise<V>):Promise<V>{
  const hit=this.ready.get(key);
  if(hit){this.ready.delete(key);this.ready.set(key,hit);return Promise.resolve(hit.value);}
  const existing=this.pending.get(key);if(existing)return existing;
  const task=Promise.resolve().then(load).then(value=>{
   const bytes=this.measure(value);
   if(!Number.isSafeInteger(bytes)||bytes<0)throw Error("Tamaño de banco inválido.");
   if(bytes<=this.budget){
    while(this.used+bytes>this.budget&&this.ready.size){
     const oldest=this.ready.keys().next().value as K,entry=this.ready.get(oldest)!;
     this.ready.delete(oldest);this.used-=entry.bytes;
    }
    this.ready.set(key,{value,bytes});this.used+=bytes;
   }
   return value;
  }).finally(()=>{this.pending.delete(key);});
  this.pending.set(key,task);return task;
 }
}
