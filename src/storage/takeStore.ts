import {validTakeQuality,type TakeQuality} from "../audio/zk-next/takeQuality.ts";
export interface StoredTake {
  id: string;
  name: string;
  type: string;
  createdAt: number;
  duration: number;
  peaks: number[];
  blob: Blob;
  quality?:TakeQuality;
}

const DB_NAME = "zk-music";
const DB_VERSION = 1;
const STORE_NAME = "takes";
let writes:Promise<unknown>=Promise.resolve();
function queueWrite<T>(work:()=>Promise<T>):Promise<T>{const result=writes.then(work,work);writes=result.catch(()=>{});return result;}
export function validStoredTake(value:unknown):value is StoredTake{
 if(!value||typeof value!=="object")return false;
 const t=value as StoredTake;
 return typeof t.id==="string"&&t.id.length>0&&t.id.length<=128&&typeof t.name==="string"&&typeof t.type==="string"&&Number.isFinite(t.createdAt)&&Number.isFinite(t.duration)&&t.duration>=0&&Array.isArray(t.peaks)&&t.peaks.length<=240&&t.peaks.every(p=>Number.isFinite(p)&&p>=0&&p<=1)&&t.blob instanceof Blob&&(t.quality===undefined||validTakeQuality(t.quality));
}

export async function packTake(take:StoredTake){
 if(!validStoredTake(take)||take.blob.size>128*1024*1024)throw new Error("Toma inválida o demasiado grande.");
 const {blob,...metadata}=take;return {...metadata,storageFormat:2 as const,bytes:await blob.arrayBuffer(),mime:blob.type};
}
export function unpackTake(value:unknown):StoredTake|null{
 if(validStoredTake(value))return value;
 if(!value||typeof value!=="object")return null;
 const p=value as Awaited<ReturnType<typeof packTake>>;
 if(p.storageFormat!==2||!(p.bytes instanceof ArrayBuffer)||p.bytes.byteLength>128*1024*1024||typeof p.mime!=="string")return null;
 const {bytes,mime,storageFormat:_,...metadata}=p;
 const take={...metadata,blob:new Blob([bytes],{type:mime})};
 return validStoredTake(take)?take:null;
}

function openDatabase(): Promise<IDBDatabase> {
  if (!("indexedDB" in window)) {
    return Promise.reject(new Error("IndexedDB no está disponible en este navegador."));
  }

  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("createdAt", "createdAt");
      }
    };

    request.onblocked=()=>reject(new Error("Almacenamiento bloqueado por otra pestaña."));
    request.onsuccess = () => {request.result.onversionchange=()=>request.result.close();resolve(request.result);};
    request.onerror = () =>
      reject(request.error ?? new Error("No se pudo abrir el almacenamiento local."));
  });
}

function waitForTransaction(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("Falló el almacenamiento local."));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("Se canceló el almacenamiento local."));
  });
}

export async function listStoredTakes(): Promise<StoredTake[]> {
  await writes;
  const database = await openDatabase();

  try {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const completion=waitForTransaction(transaction);
    const store = transaction.objectStore(STORE_NAME);

    const read = new Promise<StoredTake[]>((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result as StoredTake[]);
      request.onerror = () =>
        reject(request.error ?? new Error("No se pudieron cargar las tomas."));
    });

    const [items]=await Promise.all([read,completion]);
    return items.map(unpackTake).filter((t):t is StoredTake=>t!==null).sort((a, b) => b.createdAt - a.createdAt);
  } finally {
    database.close();
  }
}

async function mutate(operation:(store:IDBObjectStore)=>void):Promise<void>{
 const database=await openDatabase();
 try{const transaction=database.transaction(STORE_NAME,"readwrite");const completion=waitForTransaction(transaction);
  try{operation(transaction.objectStore(STORE_NAME));}catch(error){transaction.abort();await completion.catch(()=>{});throw error;}
  await completion;
 }finally{database.close();}
}
export function putStoredTake(take:StoredTake):Promise<void>{
 if(!validStoredTake(take))return Promise.reject(new Error("Toma inválida."));
 return queueWrite(async()=>{const packed=await packTake(take);await mutate(store=>{store.put(packed);});});
}
export function putStoredTakes(takes:StoredTake[]):Promise<void>{
 if(!takes.length||takes.length>2||!takes.every(validStoredTake)||new Set(takes.map(t=>t.id)).size!==takes.length)return Promise.reject(new Error("Tomas inválidas."));
 return queueWrite(async()=>{const packed=await Promise.all(takes.map(packTake));await mutate(store=>{for(const take of packed)store.put(take);});});
}
export function deleteStoredTake(id:string):Promise<void>{return queueWrite(()=>mutate(store=>{store.delete(id);}));}
export function clearStoredTakes():Promise<void>{return queueWrite(()=>mutate(store=>{store.clear();}));}
