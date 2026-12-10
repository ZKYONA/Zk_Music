import {MAX_TRACKS} from "./audio/zk-next/studioLimits";
import type {ReactNode} from "react";
export type StudioPage="record"|"takes"|"mix"|"beat"|"projects"|"voice"|"performance"|"ai";
const paths:Record<StudioPage,ReactNode>={
 record:<><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-4 0h8"/></>,
 takes:<><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3h8M7 12h2l2-4 2 8 2-4h2"/></>,
 mix:<><path d="M5 3v18M12 3v18M19 3v18"/><rect x="2" y="8" width="6" height="4" rx="1" fill="currentColor" stroke="none"/><rect x="9" y="14" width="6" height="4" rx="1" fill="currentColor" stroke="none"/><rect x="16" y="6" width="6" height="4" rx="1" fill="currentColor" stroke="none"/></>,
 beat:<><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16M3 12h18"/><path d="M5 6h2v4H5zm6 8h2v4h-2zm6-8h2v4h-2z" fill="currentColor" stroke="none"/></>,
 projects:<path d="M3 7a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>,
 voice:<><path d="M3 12h3l2-7 4 14 4-14 2 7h3"/></>,
 ai:<><path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2zM19 3v4m-2-2h4"/></>,
 performance:<><path d="M4 18a9 9 0 1 1 16 0M12 13l5-5"/><circle cx="12" cy="13" r="1.5"/></>
};
const menu:{title:string;items:{id:StudioPage;label:string;meta:string}[]}[]=[
 {title:"CREACIÓN",items:[{id:"record",label:"Grabación",meta:"PCM"},{id:"takes",label:"Biblioteca",meta:"Tomas"},{id:"mix",label:"Mezclador",meta:`${MAX_TRACKS} pistas`},{id:"beat",label:"Beat Lab",meta:"MIDI"},{id:"ai",label:"ZK AI",meta:"Letras"}]},
 {title:"ESTUDIO",items:[{id:"projects",label:"Proyectos",meta:"Local"},{id:"voice",label:"Procesamiento vocal",meta:"FX"},{id:"performance",label:"Rendimiento",meta:"Motor"}]}
];
export function StudioMenu({active,locked,onNavigate,takes}:{active:StudioPage;locked:boolean;onNavigate:(p:StudioPage)=>void;takes:number}){
 return <nav className="studio-menu" aria-label="Menú del estudio">
  {menu.map(group=><div className="studio-menu-group" key={group.title}><p className="studio-menu-label">{group.title}</p>
   {group.items.map(item=><button key={item.id} type="button" className={"studio-menu-link "+(active===item.id?"active":"")} aria-current={active===item.id?"location":undefined} disabled={locked&&["mix","beat","projects"].includes(item.id)} onClick={()=>onNavigate(item.id)}>
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" fill="none">{paths[item.id]}</svg>
    <span>{item.label}</span><small>{item.id==="takes"?takes:item.meta}</small>
   </button>)}
  </div>)}
 </nav>;
}
