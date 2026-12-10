import {cleanDeliveryMetadata,inspectDeliveryWav,deliveryManifest,type DeliveryInspection} from "./audio/zk-next/distributionCheck";
import {planDeliveryVersion,type DeliveryVersion} from "./audio/zk-next/deliveryVersions";
import {balanceVocalLayers} from "./audio/zk-next/vocalLayerBalance";
import {selectProductionMix} from "./audio/zk-next/autoMixSelect";
import {reviewCompositions} from "./audio/zk-next/compositionReview";
import {buildCompositionBatch,type CompositionFailure} from "./audio/zk-next/compositionBatch";
import {planEqMatch,acceptEqMatch,spectralDistance,EQ_MATCH_MAX_SECONDS,type EqMatchCandidate,type EqMatchTrial} from "./audio/zk-next/eqMatch";
import {measureReference} from "./audio/zk-next/referenceClient";
import type {ReferenceMetrics} from "./audio/zk-next/referenceMatch";
import {ReferenceMatch} from "./ReferenceMatch";
import {improveProduction} from "./audio/zk-next/autoImprove";
import type {recordSignature} from "./audio/zk-next/signature";
import {CompositionLab,type CompositionCandidate} from "./CompositionLab";
import {COMPOSITION_NAMES,type CompositionStyle} from "./audio/zk-next/voiceProducer";
import {HitLabPanel} from "./HitLabPanel";
import {HIT_PROFILES,HIT_DETAILS,HIT_MAX_SECONDS,planHitVersion,type HitVersion,type HitProfile} from "./audio/zk-next/hitLab";
import {reviewMaster} from "./audio/zk-next/mastering";
import {MixCommandPanel} from "./MixCommandPanel";
import {VoiceProducer,type VoiceProductionOptions} from "./VoiceProducer";
import {produceMusic} from "./audio/zk-next/voiceProducerClient";
import {ParametricEq} from "./ParametricEq";
import {GROUPS,GROUP_NAMES,audibleTracks,type Group,type GroupMixer,type GroupSettings} from "./audio/zk-next/groupMixer";
import {MAX_TRACKS,MAX_PROJECT_BYTES} from "./audio/zk-next/studioLimits.ts";
import {gridSeconds,snapOffset,musicalPosition,timelineTicks,type GridMode} from "./audio/zk-next/timelineGrid";
import {DEFAULT_FX,type TrackFx} from "./audio/zk-next/track-fx.worklet.js";
import {MixerDesk} from "./MixerDesk";
import {meterFraction,METER_FLOOR} from "./audio/zk-next/meters";
import {TrackAutomation} from "./TrackAutomation";
import {sliceAutomation} from "./audio/zk-next/automation";
import type {TrackCompressor} from "./audio/zk-next/track-compressor.worklet.js";
import {canDuplicate,duplicateTrack,moveTrack,repeatTrack,repeatCapacity,alignTrack} from "./audio/zk-next/arrangement";
import {FLAT_EQ} from "./audio/zk-next/trackEq";
import {exportStem} from "./audio/zk-next/stemClient";
import {storeZip,ZIP_LIMIT,type ZipEntry} from "./audio/zk-next/zipStore";
import {BeatSequencer} from "./BeatSequencer";
import {initialHistory,commitHistory,undoHistory,redoHistory} from "./audio/zk-next/history";
import {MIX_ROLES,MIX_ROLE_NAMES,MIX_STYLES,MIX_STYLE_NAMES,inferMixRole,measureClip,smartSettings,type MixRole,type MixStyle} from "./audio/zk-next/smartMix";
import {clipRange,clipLength,splitClip} from "./audio/zk-next/clips";
import {analyzePcm} from "./audio/zk-next/pcm";
import {StudioTransport} from "./StudioTransport";
import type {MasterTarget} from "./audio/zk-next/mastering";
import {loadProject,saveProject,listProjects,deleteProject,saveRecovery,loadRecovery,clearRecovery,type MixProject,type ProjectSummary} from "./storage/projectStore";
import {encodeProject,decodeProject} from "./storage/projectFile";
import {useEffect,useRef,useState} from "react";
import type {RecordedTake} from "./TakeLibrary";
import {renderStudioMix,type StudioTrack,type RenderedMix} from "./audio/zk-next/mixClient";
interface Props {onSignatureChoice?:(choice:Parameters<typeof recordSignature>[1])=>void;pendingProduction?:{id:string;options:VoiceProductionOptions}|null;onProductionConsumed?:()=>void;guided?:boolean;navigation?:{page:"mix"|"beat"|"projects";request:number};takes:RecordedTake[];onSave:(mix:RenderedMix)=>Promise<void>;onUseBacking?:(blob:Blob,name:string,tempo:number)=>Promise<void>;onClose:()=>void}
export function MixStudio({onSignatureChoice,takes,onSave,onUseBacking,onClose,navigation,guided=false,pendingProduction,onProductionConsumed}:Props){
  const [history,setHistory]=useState(()=>initialHistory<StudioTrack[]>([]));
  const tracks=history.present;
  function setTracks(change:StudioTrack[]|((old:StudioTrack[])=>StudioTrack[])){setHistory(old=>commitHistory(old,typeof change==="function"?change(old.present):change));}
  function resetTracks(next:StudioTrack[]){setAutoReport("");setHistory(initialHistory(next));setMixRoles({});setMixReport("");setRepeatCounts({});}
  function historyAction(redo:boolean){setHistory(old=>redo?redoHistory(old):undoHistory(old));setDirty(true);setProjectDirty(true);}
  const dragPreview=useRef<number|null>(null);
  const [dragOffset,setDragOffset]=useState<number|null>(null);
  const [beatLab,setBeatLab]=useState(false);
  const handledNavigation=useRef(-1);
  const projectRegion=useRef<HTMLDivElement|null>(null);
  const beatRegion=useRef<HTMLDivElement|null>(null);
  const [playhead,setPlayhead]=useState(0);
  const trackRegions=useRef(new Map<string,HTMLElement>());
  function inspectTrack(id:string){const element=trackRegions.current.get(id);element?.scrollIntoView({block:"start",behavior:"instant"});element?.focus({preventScroll:true});}
  const [playing,setPlaying]=useState(false);
  const [meters,setMeters]=useState<Record<string,number>>({});
  const [grid,setGrid]=useState<GridMode>("seconds");
  const [repeatCounts,setRepeatCounts]=useState<Record<string,number>>({});
  const [tempo,setTempo]=useState(140);
  const drag=useRef<{id:string;x:number;offset:number;width:number;span:number}|null>(null);
  const [master,setMaster]=useState<MasterTarget>("off");
  const [groups,setGroups]=useState<GroupMixer>({});
  function updateGroup(group:Group,patch:Partial<GroupSettings>){setGroups(old=>({...old,[group]:{gainDb:0,mute:false,...old[group],...patch}}));setDirty(true);setProjectDirty(true);}
  const [mixStyle,setMixStyle]=useState<MixStyle>("balanced");
  const [mixRoles,setMixRoles]=useState<Record<string,MixRole>>({});
  const [mixReport,setMixReport]=useState("");
  const [autoReport,setAutoReport]=useState("");
  const [compositions,setCompositions]=useState<CompositionCandidate[]>([]),[compositionFailures,setCompositionFailures]=useState<CompositionFailure[]>([]);
  useEffect(()=>{setCompositions([]);setCompositionFailures([]);},[tracks]);
  const [hitVersions,setHitVersions]=useState<HitVersion[]>([]),[hitStatus,setHitStatus]=useState("");
  const [applyFx,setApplyFx]=useState(false);
  const [projectName,setProjectName]=useState("Mi proyecto");
  const [releaseArtist,setReleaseArtist]=useState(""),[releaseCredits,setReleaseCredits]=useState(""),[releaseIsrc,setReleaseIsrc]=useState(""),[releaseExplicit,setReleaseExplicit]=useState(false);
  const [deliveryReview,setDeliveryReview]=useState<{source:Blob;inspection:DeliveryInspection}|null>(null);

  const [projectLyrics,setProjectLyrics]=useState("");
  const [projectId,setProjectId]=useState<string|null>(null);
  const [projectList,setProjectList]=useState<ProjectSummary[]>([]);
  const [selectedProject,setSelectedProject]=useState("");
  const [projectMessage,setProjectMessage]=useState("");
  const [projectDirty,setProjectDirty]=useState(false);
  const [selected,setSelected]=useState("");
  const [preview,setPreview]=useState<RenderedMix|null>(null);
  useEffect(()=>{setDeliveryReview(null);},[tracks,groups,master,preview]);
  const [url,setUrl]=useState("");
  const [operationBusy,setBusy]=useState(false);
  const [beatBusy,setBeatBusy]=useState(false);
  const busy=operationBusy||beatBusy;
  const [dirty,setDirty]=useState(true);
  const [error,setError]=useState("");
  const lock=useRef(false);
  const recoveryQueue=useRef<Promise<void>>(Promise.resolve());
  const recoveryEpoch=useRef(0);
  const [recovery,setRecovery]=useState<MixProject|null>(null);
  const [recoveryState,setRecoveryState]=useState("");
  const recoveryReady=useRef(false);
  useEffect(()=>{setHitVersions([]);setHitStatus("");},[tracks,groups,master,tempo,grid,projectName,projectLyrics]);
  const [recoveryLoaded,setRecoveryLoaded]=useState(false);
  useEffect(()=>{
    if(!navigation||handledNavigation.current===navigation.request)return;
    if(navigation.page==="beat"&&(busy||playing))return;
    handledNavigation.current=navigation.request;
    if(navigation.page==="beat"){setBeatLab(true);requestAnimationFrame(()=>beatRegion.current?.scrollIntoView({block:"start",behavior:"instant"}));}
    if(navigation.page==="projects")projectRegion.current?.scrollIntoView({block:"start",behavior:"instant"});
  },[navigation,busy,playing]);
  useEffect(()=>{if(!preview)return;const u=URL.createObjectURL(preview.blob);setUrl(u);return()=>URL.revokeObjectURL(u);},[preview]);
  useEffect(()=>{let alive=true;void listProjects().then(rows=>{if(alive){setProjectList(rows);setSelectedProject(rows[0]?.id??"");}}).catch(()=>{});return()=>{alive=false;};},[]);
  useEffect(()=>{let alive=true;void loadRecovery().then(p=>{if(alive){recoveryReady.current=true;setRecovery(p);}}).catch(()=>{if(alive){recoveryReady.current=false;setRecoveryState("Recuperación no disponible: conserva un respaldo manual.");}}).finally(()=>{if(alive)setRecoveryLoaded(true);});return()=>{alive=false;};},[]);
  useEffect(()=>{
    if(!recoveryLoaded||!recoveryReady.current||!projectDirty||!tracks.length||recovery)return;
    const epoch=recoveryEpoch.current;
    const snapshot:MixProject={version:1,name:projectName.trim()||"Mi proyecto",updatedAt:Date.now(),tracks,master,tempo,grid,groups,lyrics:projectLyrics};
    setRecoveryState("Preparando respaldo…");
    const timer=setTimeout(()=>{
      recoveryQueue.current=recoveryQueue.current.catch(()=>{}).then(async()=>{
        if(epoch!==recoveryEpoch.current)return;
        try{await saveRecovery(snapshot);if(epoch===recoveryEpoch.current)setRecoveryState("Respaldo de recuperación guardado.");}
        catch{if(epoch===recoveryEpoch.current)setRecoveryState("No se pudo respaldar: exporta el proyecto manualmente.");}
      });
    },700);
    return()=>clearTimeout(timer);
  },[tracks,master,tempo,grid,groups,projectName,projectLyrics,projectDirty,recoveryLoaded,recovery]);
  useEffect(()=>{if(!projectDirty)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[projectDirty]);
  async function discardRecovery(){
    recoveryEpoch.current++;await recoveryQueue.current.catch(()=>{});await clearRecovery();setRecovery(null);setRecoveryState("");
  }
  function restoreRecovery(){if(!recovery)return;if(projectDirty&&!window.confirm("¿Reemplazar la edición actual por el respaldo?"))return;applyProject(recovery);setRecovery(null);setRecoveryState("Respaldo recuperado como copia sin guardar.");}
  const currentProject=()=>({version:1 as const,id:projectId??crypto.randomUUID(),name:projectName.trim()||"Mi proyecto",updatedAt:Date.now(),tracks,master,tempo,grid,groups,lyrics:projectLyrics});
  function applyProject(p:Awaited<ReturnType<typeof loadProject>>){if(!p)return;setReleaseArtist("");setReleaseCredits("");setReleaseIsrc("");setReleaseExplicit(false);setDeliveryReview(null);recoveryEpoch.current++;resetTracks(p.tracks);setMaster(p.master??"off");setTempo(p.tempo??140);setGrid(p.grid??"seconds");setGroups(p.groups??{});setProjectName(p.name);setProjectLyrics(p.lyrics??"");setProjectId(p.id??null);setPreview(null);setDirty(true);setProjectDirty(!p.id);}
  async function projectAction(save:boolean,copy=false){
    if(lock.current||compositions.length&&!window.confirm("¿Descartar las composiciones sin guardar?"))return;lock.current=true;setBusy(true);setError("");setProjectMessage("");
    try{
      if(save){const current=currentProject();const p=copy?{...current,id:crypto.randomUUID(),name:(current.name.slice(0,112)+" · Copia")}:current;await saveProject(p);setProjectName(p.name);setProjectId(p.id);setSelectedProject(p.id);setProjectDirty(false);try{setProjectList(await listProjects());}catch{setRecoveryState("Proyecto guardado; no se pudo actualizar la lista.");}// Never clear an unresolved recovery belonging to a previous session.
        if(recoveryReady.current&&!recovery){try{await discardRecovery();}catch{setRecoveryState("Proyecto guardado; no se pudo limpiar el respaldo.");}}setProjectMessage("Proyecto guardado localmente.");}
      else{const p=await loadProject(selectedProject||undefined);if(!p){setProjectMessage("No hay un proyecto guardado.");return;}await clearCurrentRecovery();applyProject(p);setProjectMessage("Proyecto restaurado.");}
    }catch(e){setError(e instanceof Error||e instanceof DOMException?e.message:"No se pudo acceder al proyecto.");}finally{lock.current=false;setBusy(false);}
  }
  async function clearCurrentRecovery(){
    recoveryEpoch.current++;
    await recoveryQueue.current.catch(()=>{});
    if(recoveryReady.current&&!recovery){try{await clearRecovery();setRecoveryState("");}catch{setRecoveryState("No se pudo limpiar el respaldo anterior.");}}
  }
  async function newProject(){
    if(lock.current)return;
    if((projectDirty||compositions.length)&&!window.confirm("¿Descartar los cambios o composiciones sin guardar?"))return;
    lock.current=true;setBusy(true);
    try{await clearCurrentRecovery();setReleaseArtist("");setReleaseCredits("");setReleaseIsrc("");setReleaseExplicit(false);setDeliveryReview(null);setProjectId(null);setProjectName("Mi proyecto");setProjectLyrics("");resetTracks([]);setMaster("off");setTempo(140);setGrid("seconds");setGroups({});setPreview(null);setProjectDirty(false);setDirty(true);setProjectMessage("Proyecto nuevo.");}
    finally{lock.current=false;setBusy(false);}
  }
  async function closeMixer(){
    if(lock.current||beatBusy)return;
    if(compositions.length&&!window.confirm("¿Cerrar sin guardar ninguna de las composiciones?"))return;
    if(!projectDirty){onClose();return;}
    if(!recoveryLoaded||!recoveryReady.current){setError("No se pudo comprobar la recuperación. Guarda el proyecto o exporta un respaldo antes de cerrar.");return;}
    if(recovery){setError("Hay una sesión anterior pendiente. Guarda este proyecto o resuelve el respaldo antes de cerrar.");return;}
    lock.current=true;setBusy(true);setError("");
    try{
      recoveryEpoch.current++;
      await recoveryQueue.current.catch(()=>{});
      if(tracks.length){
        const {id:_,...snapshot}=currentProject();
        await saveRecovery(snapshot);
      }else{await clearRecovery();}
      onClose();
    }catch(e){setError(e instanceof Error?e.message:"No se pudo respaldar la sesión; el mezclador sigue abierto.");}
    finally{lock.current=false;setBusy(false);}
  }
  async function removeProject(){
    if(!selectedProject||lock.current||!window.confirm("¿Eliminar el proyecto guardado? Las tomas originales no se eliminan."))return;
    lock.current=true;setBusy(true);setError("");
    try{await deleteProject(selectedProject);if(projectId===selectedProject){setProjectId(null);setProjectDirty(true);}const rows=await listProjects();setProjectList(rows);setSelectedProject(rows[0]?.id??"");setProjectMessage("Proyecto eliminado.");}
    catch(e){setError(e instanceof Error?e.message:"No se pudo eliminar.");}finally{lock.current=false;setBusy(false);}
  }
  async function exportProject(){
    if(lock.current)return;lock.current=true;setBusy(true);setError("");setProjectMessage("Verificando audio del respaldo…");
    try{
      const p=currentProject(),blob=await encodeProject(p),u=URL.createObjectURL(blob),link=document.createElement("a");
      link.href=u;link.download=(p.name.replace(/[\\/:*?"<>|]/g,"_")||"proyecto")+".zkmix";
      document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);
      setProjectMessage("Archivo de proyecto preparado.");
    }catch(e){setProjectMessage("");setError(e instanceof Error?e.message:"No se pudo exportar.");}
    finally{lock.current=false;setBusy(false);}
  }
  async function importProject(file:File|undefined){
    if(!file||lock.current)return;
    if(projectDirty&&!window.confirm("¿Reemplazar los cambios sin guardar?"))return;
    lock.current=true;setBusy(true);setError("");
    try{const p=await decodeProject(file);await clearCurrentRecovery();applyProject(p);setProjectMessage("Proyecto importado. Guárdalo para conservarlo localmente.");}
    catch(e){setError(e instanceof Error?e.message:"No se pudo importar el proyecto.");}finally{lock.current=false;setBusy(false);}
  }
  function add(items:{name:string;blob:Blob;duration:number;peaks?:number[]}[]){
    if(items.some(t=>!Number.isFinite(t.duration)||t.duration<=0||t.duration>300)){setError("Duración de pista inválida.");return;}
    if(tracks.reduce((sum,t)=>sum+t.blob.size,0)+items.reduce((sum,t)=>sum+t.blob.size,0)>MAX_PROJECT_BYTES){setError("El proyecto supera 128 MiB de archivos.");return;}
    if(tracks.length+items.length>MAX_TRACKS){setError(`El proyecto admite ${MAX_TRACKS} pistas. Libera espacio antes de añadir más.`);return;}
    setTracks(old=>[...old,...items.map(t=>({name:t.name,blob:t.blob,duration:t.duration,peaks:t.peaks,id:crypto.randomUUID(),gainDb:0,pan:0,offset:0,mute:false,solo:false}))]);setDirty(true);setProjectDirty(true);
  }
  function update(id:string,patch:Partial<StudioTrack>){setTracks(old=>old.map(t=>t.id===id?{...t,...patch}:t));setDirty(true);setProjectDirty(true);}
  function splitTrack(t:StudioTrack){
    if(!canDuplicate(tracks,t)){setError("La división supera el límite de pistas o memoria.");return;}
    try{const [a,b]=splitClip(t,playhead,crypto.randomUUID());if(t.automation){const cut=(playhead-t.offset)/clipLength(t);a.automation=sliceAutomation(t.automation,0,cut);b.automation=sliceAutomation(t.automation,cut,1);}setTracks(old=>old.flatMap(x=>x.id===t.id?[a,b]:[x]));setDirty(true);setProjectDirty(true);setError("");}
    catch(e){setError(e instanceof Error?e.message:"No se pudo dividir.");}
  }
  function duplicate(t:StudioTrack){
    try{setTracks(duplicateTrack(tracks,t.id,crypto.randomUUID()));setDirty(true);setProjectDirty(true);setError("");}catch(e){setError(e instanceof Error?e.message:"No se pudo duplicar.");}
  }
  function repeat(t:StudioTrack,count:number){
    try{const next=repeatTrack(tracks,t.id,Array.from({length:count},()=>crypto.randomUUID()));setTracks(next);setDirty(true);setProjectDirty(true);setError("");}
    catch(e){setError(e instanceof Error?e.message:"No se pudo repetir el clip.");}
  }
  function align(t:StudioTrack,position:number){
    try{const next=alignTrack(tracks,t.id,position);if(next!==tracks){setTracks(next);setDirty(true);setProjectDirty(true);}setError("");}
    catch(e){setError(e instanceof Error?e.message:"No se pudo alinear.");}
  }
  function reorder(t:StudioTrack,direction:-1|1){setTracks(old=>moveTrack(old,t.id,direction));setDirty(true);setProjectDirty(true);}
  async function importFiles(files:FileList|null){
    if(!files||lock.current)return;lock.current=true;setBusy(true);setError("");
    try{
      const items=[];let bytes=tracks.reduce((s,t)=>s+t.blob.size,0);
      if(tracks.length+files.length>MAX_TRACKS)throw new Error(`Selecciona hasta ${MAX_TRACKS-tracks.length} archivos más. No se importó ninguno.`);
      for(const file of Array.from(files)){
        bytes+=file.size;if(bytes>MAX_PROJECT_BYTES)throw new Error("Límite de archivos: 128 MiB.");
        const b=await new OfflineAudioContext(1,1,48000).decodeAudioData(await file.arrayBuffer());
        if(b.duration>300)throw new Error("Cada pista debe durar menos de 5 minutos.");
        const peaks=analyzePcm({sampleRate:b.sampleRate,channels:Array.from({length:Math.min(2,b.numberOfChannels)},(_,i)=>b.getChannelData(i))},96).peaks;
        items.push({name:file.name,blob:file,duration:b.duration,peaks});
      }
      add(items);
    }catch(e){setError(e instanceof Error?e.message:"No se pudo importar.");}
    finally{lock.current=false;setBusy(false);}
  }
  async function downloadStem(track:StudioTrack,index:number){
    if(lock.current)return;lock.current=true;setBusy(true);setError("");setProjectMessage("");
    try{
      const length=Math.max(0,...tracks.map(t=>t.offset+clipLength(t)));
      const blob=await exportStem(track,length),u=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=u;a.download=`${String(index+1).padStart(2,"0")}-${track.name.replace(/[\\/:*?"<>|]/g,"_").slice(0,100)}-stem.wav`;
      document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);
      setProjectMessage("Pista WAV alineada exportada.");
    }catch(e){setError(e instanceof Error?e.message:"No se pudo exportar la pista.");}
    finally{lock.current=false;setBusy(false);}
  }
  async function exportReleasePack(){
    if(lock.current||playing||!tracks.length)return;
    lock.current=true;setBusy(true);setError("");setProjectMessage("");
    try{
      const metadata=cleanDeliveryMetadata({title:projectName,artist:releaseArtist,credits:releaseCredits,isrc:releaseIsrc,explicit:releaseExplicit});
      if(dirty||!preview)throw Error("Primero genera y escucha una preescucha actualizada.");
      if(tracks.some(t=>t.solo))throw Error("Desactiva solo en todas las pistas antes de preparar la entrega.");
      const result=preview;
      const inspection=inspectDeliveryWav(await result.blob.arrayBuffer(),result.master);
      setDeliveryReview({source:result.blob,inspection});
      const manifest=deliveryManifest(metadata,inspection,result.master,tempo);
      const blob=await storeZip([{name:"master.wav",blob:result.blob},{name:"metadata.json",blob:new Blob([JSON.stringify(manifest,null,2)],{type:"application/json"})},{name:"LEEME.txt",blob:new Blob(["ZK Music · entrega de canción\\nEscucha el WAV completo. Los metadatos se entregan por separado, no incrustados. Revisa los avisos del informe y los requisitos de tu distribuidora. No acredita derechos ni registra un ISRC.\\n"],{type:"text/plain"})}]);
      const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=(metadata.title.replace(/[\\/:*?"<>|]/g,"_")||"proyecto")+"-entrega.zip";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);
      setProjectMessage("Paquete de entrega exportado · "+inspection.warnings.length+" avisos técnicos. Revisa el informe antes de distribuir.");
    }catch(e){setError(e instanceof Error?e.message:"No se pudo preparar la entrega.");}
    finally{lock.current=false;setBusy(false);}
  }
  async function downloadDelivery(version:DeliveryVersion){
    if(lock.current||playing||!tracks.length)return;
    lock.current=true;setBusy(true);setError("");setProjectMessage("");
    try{
      const plan=planDeliveryVersion(tracks,groups,version);
      if(!plan.included)throw Error("No hay pistas audibles asignadas a los grupos de esta versión.");
      const result=await renderStudioMix(plan.tracks,"off",groups);
      const u=URL.createObjectURL(result.blob),a=document.createElement("a");
      a.href=u;a.download=(projectName.trim().replace(/[\\/:*?"<>|]/g,"_")||"proyecto")+"-"+version+".wav";
      document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);
      setProjectMessage("Versión "+(version==="acapella"?"acapella":"instrumental")+" exportada · "+plan.included+" pistas · WAV 24 bits / 48 kHz."+(plan.unassigned?" "+plan.unassigned+" pistas sin grupo excluidas.":""));
    }catch(e){setError(e instanceof Error?e.message:"No se pudo exportar la versión.");}
    finally{lock.current=false;setBusy(false);}
  }
  async function downloadStemPack(){
    if(lock.current||playing||!tracks.length)return;
    lock.current=true;setBusy(true);setError("");setProjectMessage("");
    try{
      const length=Math.max(...tracks.map(t=>t.offset+clipLength(t))),entries:ZipEntry[]=[];
      let size=0;
      for(const [i,t] of tracks.entries()){
        setProjectMessage(`Exportando pista ${i+1} de ${tracks.length}…`);
        const blob=await exportStem(t,length);
        size+=blob.size;if(size>ZIP_LIMIT-65536)throw new Error("El paquete supera 128 MiB. Exporta las pistas por separado.");
        const safe=t.name.replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g,"_").slice(0,64).replace(/[. ]+$/,"")||"pista";
        entries.push({name:`${String(i+1).padStart(2,"0")}-${safe}.wav`,blob});
      }
      entries.push({name:"LEEME.txt",blob:new Blob(["ZK Music · stems pre-fader alineados\nWAV 24 bits / 48 kHz. Incluye recorte, posición y fundidos. No aplica mute, solo, EQ, compresión, fader, panorámica ni master. Importa todos los archivos WAV desde el tiempo cero en tu DAW.\n"],{type:"text/plain"})});
      const blob=await storeZip(entries),u=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=u;a.download=(projectName.trim().replace(/[\\/:*?"<>|]/g,"_")||"proyecto")+"-stems.zip";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);
      setProjectMessage(`${tracks.length} stems WAV exportados en un ZIP.`);
    }catch(e){setProjectMessage("");setError(e instanceof Error?e.message:"No se pudo exportar el paquete.");}
    finally{lock.current=false;setBusy(false);}
  }
  async function applySmartMix(quick=false){
    if(lock.current||playing||!tracks.length)return;
    lock.current=true;setBusy(true);setError("");setMixReport("");
    try{
      const active=audibleTracks(tracks,groups);
      if(!active.length)throw new Error("No hay pistas audibles.");
      const context=new OfflineAudioContext(2,1,48000),patches=new Map<string,Partial<StudioTrack>>();
      let silent=0;
      for(const t of active){
        const audio=await context.decodeAudioData(await t.blob.arrayBuffer());
        if(audio.duration>300.00003)throw new Error("El análisis admite clips de hasta cinco minutos.");
        const range=clipRange(t,audio.duration,audio.sampleRate);
        const levels=measureClip(Array.from({length:Math.min(2,audio.numberOfChannels)},(_,i)=>audio.getChannelData(i)),audio.sampleRate,range.first,range.last);
        const settings=smartSettings(levels,mixRoles[t.id]??inferMixRole(t.name),quick?"balanced":mixStyle,active.length);
        if(!settings){silent++;continue;}
        patches.set(t.id,!quick&&applyFx?settings:{gainDb:settings.gainDb});
      }
      if(patches.size){setTracks(old=>old.map(t=>patches.has(t.id)?{...t,...patches.get(t.id)}:t));setDirty(true);setProjectDirty(true);}
      setMixReport(`${patches.size} pistas ajustadas · ${silent} silenciosas omitidas. ${!quick&&applyFx?"Volumen, EQ y compresión":"Solo volumen"}. Revisa la mezcla; puedes deshacer en un paso.`);
    }catch(e){setError(e instanceof Error?e.message:"No se pudo analizar la mezcla.");}
    finally{lock.current=false;setBusy(false);}
  }
  async function render(save:boolean,download=false,override?:MasterTarget){
    if(lock.current)return;lock.current=true;setBusy(true);setError("");
    try{const target=override??master;const result=!dirty&&preview&&target===master?preview:await renderStudioMix(tracks,target,groups);if(override!==undefined&&override!==master){setMaster(override);setProjectDirty(true);}setPreview(result);setDirty(false);if(save)await onSave(result);
      if(download){const u=URL.createObjectURL(result.blob),a=document.createElement("a");a.href=u;a.download=(projectName.trim().replace(/[\\/:*?"<>|]/g,"_")||"mezcla")+".wav";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}}
    catch(e){setError(e instanceof Error?e.message:"No se pudo mezclar.");}finally{lock.current=false;setBusy(false);}
  }
  async function tryReferenceEq(source:Blob,original:ReferenceMetrics,reference:ReferenceMetrics,start:number):Promise<EqMatchTrial>{
    const unchanged=(message:string)=>({candidate:null,message});
    if(lock.current||busy||playing||dirty||projectDirty||!projectId||!preview?.master||preview.blob!==source||master==="off"||preview.stats.duration>EQ_MATCH_MAX_SECONDS)return unchanged("Guarda una mezcla masterizada de hasta 120 s antes de probar el ajuste.");
    const plan=planEqMatch(tracks,original,reference,groups);
    if(!plan)return unchanged("Sin ajuste justificado: compara fragmentos equivalentes de al menos 2 s y usa una pista instrumental sin EQ personalizada.");
    lock.current=true;setBusy(true);setError("");
    try{
      const rendered=await renderStudioMix(plan.tracks,master,groups),measured=await measureReference(rendered.blob,start);
      if(!acceptEqMatch(original,measured,reference,preview,rendered))return unchanged("Prueba descartada: la mejora espectral o las protecciones técnicas no fueron suficientes. Mezcla intacta.");
      return {candidate:{source,originalLufs:preview.master.outputLufs!,sourceTracks:tracks,projectId,tracks:plan.tracks,render:rendered,before:spectralDistance(original,reference)!,after:spectralDistance(measured,reference)!,changed:plan.changed,eq:plan.eq},message:"Ajuste candidato aceptado técnicamente. Escucha antes de guardar."};
    }catch(e){return unchanged("No se pudo completar la prueba; la mezcla original se conserva. "+(e instanceof Error?e.message:""));}finally{lock.current=false;setBusy(false);}
  }
  async function saveReferenceEq(v:EqMatchCandidate){
    if(lock.current||busy||playing||dirty||projectDirty||!projectId||v.projectId!==projectId||v.source!==preview?.blob||v.sourceTracks!==tracks)throw Error("La sesión cambió. Vuelve a generar la prueba.");
    lock.current=true;setBusy(true);setError("");
    try{
      const p:MixProject={...currentProject(),id:crypto.randomUUID(),name:projectName.slice(0,100)+" · EQ Match",tracks:v.tracks};
      await saveProject(p);applyProject(p);setSelectedProject(p.id!);setPreview(v.render);setDirty(false);setProjectDirty(false);setProjectMessage("EQ Match guardado como copia. Original conservado.");setAutoReport("EQ Match · copia independiente guardada.");
      try{setProjectList(await listProjects());}catch{}
    }finally{lock.current=false;setBusy(false);}
  }
  async function generateHitVersions(){
    if(lock.current||busy||playing||projectDirty||!projectId||!tracks.length)return;
    const duration=Math.max(...tracks.map(t=>t.offset+clipLength(t)));
    if(duration>HIT_MAX_SECONDS)return;
    lock.current=true;setBusy(true);setError("");setHitVersions([]);
    try{
      const versions:HitVersion[]=[];
      for(const profile of HIT_PROFILES){
        setHitStatus("Procesando "+(versions.length+1)+"/3 · "+HIT_DETAILS[profile].name+"…");
        const variant=planHitVersion(tracks,profile,groups),result=await renderStudioMix(variant,HIT_DETAILS[profile].master,groups);
        versions.push({profile,tracks:variant,result});
      }
      setHitVersions(versions);setHitStatus("3 versiones listas. Compara antes de elegir.");
    }catch(e){setHitStatus("No se pudieron completar las comparativas.");setError(e instanceof Error?e.message:"Hit Lab no pudo renderizar.");}finally{lock.current=false;setBusy(false);}
  }
  async function chooseHitVersion(profile:HitProfile){
    const v=hitVersions.find(x=>x.profile===profile);
    if(!v||lock.current||busy||playing||projectDirty||!projectId)return;
    lock.current=true;setBusy(true);setError("");
    try{
      const p:MixProject={...currentProject(),id:crypto.randomUUID(),name:projectName.slice(0,85)+" · "+HIT_DETAILS[profile].name,tracks:v.tracks,master:HIT_DETAILS[profile].master};
      await saveProject(p);applyProject(p);setSelectedProject(p.id!);setPreview(v.result);setDirty(false);setProjectDirty(false);setProjectMessage("Versión elegida guardada como copia. Original conservado.");setAutoReport("Versión de Hit Lab guardada como copia · "+HIT_DETAILS[profile].name+".");onSignatureChoice?.({kind:"mix",value:profile});
      try{setProjectList(await listProjects());}catch{}
      setHitVersions([]);setHitStatus("");
    }catch(e){setError(e instanceof Error?e.message:"No se pudo guardar la versión.");}finally{lock.current=false;setBusy(false);}
  }
  async function buildProduction(options:VoiceProductionOptions,seed:number):Promise<CompositionCandidate>{
      const r=await produceMusic(options,seed);
      const gain=(rms:number,target:number,max:number)=>Math.max(-36,Math.min(max,target-rms));
      const leadCount=Math.max(1,options.voices.filter(v=>v.role==="lead").length);
      const next:StudioTrack[]=r.voices.map((v,i)=>{const input=options.voices[i],lead=input.role==="lead",fxPlan=r.vocalFxPlans[i];return {id:crypto.randomUUID(),name:i===0&&r.voices.length===1?"Voz · afinada y limpia":(lead?"Voz principal · ":"Coro · ")+input.file.name.slice(0,80),blob:v.blob,duration:v.analysis.duration,peaks:v.analysis.peaks,gainDb:gain(v.stats.rmsDb,(lead?-19:-26)-3*Math.log2(leadCount),8),pan:lead?0:i%2===0?-.16:.16,offset:input.offset,mute:false,solo:false,group:lead?"vocals":"backing",eq:fxPlan?.eq??{low:-2,mid:1.5,high:1.5,highpass:80},fx:fxPlan?.fx??{...DEFAULT_FX,reverb:lead?.08:.13,echo:.045,delayMs:Math.round(60000/r.rhythm.bpm/2),feedback:.22},...(fxPlan?.compressor?{compressor:fxPlan.compressor}:{})};});
      r.vocalRidePlans.forEach((plan,i)=>{if(plan?.adjusted&&next[i]?.group==="vocals")next[i].automation=plan.points;});
      const beatGain=gain(r.beatRmsDb,r.voices.length?-24:-19,0);
      const spaceEq=r.mixSpaceReport?.status==="adjusted"?r.mixSpaceReport.eq:undefined;
      if(r.parts.length){const names={drums:"Batería",bass:"Bajo",instruments:"Melodía y acordes"};for(const {role,audio:a} of r.parts)next.push({id:crypto.randomUUID(),name:names[role]+" · "+options.genre,blob:a.blob,duration:a.analysis.duration,peaks:a.analysis.peaks,gainDb:beatGain,pan:0,offset:0,mute:false,solo:false,group:role,...(role==="instruments"&&spaceEq?{eq:spaceEq}:{})});}
      else if(r.beat){next.push({id:crypto.randomUUID(),name:"Instrumental · "+options.genre,blob:r.beat.blob,duration:r.beat.analysis.duration,peaks:r.beat.analysis.peaks,gainDb:beatGain,pan:0,offset:0,mute:false,solo:false,group:"instruments",...(spaceEq?{eq:spaceEq}:{})});}
      else throw Error("La producción no devolvió una instrumental.");
      if(r.double&&r.doubleIndex>=0){const d=r.double;next.push({id:crypto.randomUUID(),name:"Doble vocal · estéreo",blob:d.blob,duration:d.analysis.duration,peaks:d.analysis.peaks,gainDb:gain(d.stats.rmsDb,-30,0),pan:0,offset:options.voices[r.doubleIndex].offset,mute:false,solo:false,group:"backing",eq:{low:-3,mid:-1,high:-1,highpass:120}});}
      if(r.harmony&&r.harmonyIndex>=0){const h=r.harmony;next.push({id:crypto.randomUUID(),name:"Armonía vocal · "+(options.harmony==="lower"?"inferior":"superior"),blob:h.blob,duration:h.analysis.duration,peaks:h.analysis.peaks,gainDb:gain(h.stats.rmsDb,-29,0),pan:options.harmony==="lower"?-.18:.18,offset:options.voices[r.harmonyIndex].offset,mute:false,solo:false,group:"backing",eq:{low:-3,mid:-1,high:-1,highpass:120},fx:{...DEFAULT_FX,reverb:.16,echo:0}});}
      const vocalTracks=next.filter(t=>t.group==="vocals"||t.group==="backing");
      const vocalAudio=[...r.voices,...(r.double&&r.doubleIndex>=0?[r.double]:[]),...(r.harmony&&r.harmonyIndex>=0?[r.harmony]:[])];
      const layerBalance=balanceVocalLayers(vocalTracks.map((t,i)=>({role:t.group==="vocals"?"lead":"backing",gainDb:t.gainDb,rmsDb:vocalAudio[i].stats.rmsDb,peakDb:vocalAudio[i].stats.peakDb})));
      vocalTracks.forEach((t,i)=>{t.gainDb=layerBalance.gains[i];});
      const target=options.master??"balanced";
      let result=await renderStudioMix(next,target,{}),finalTracks=next,improveMessage="";
      if(options.autoImprove!==false&&!options.compareCompositions){const improved=await improveProduction(next,result,t=>renderStudioMix(t,target,{}));result=improved.result;finalTracks=improved.tracks;improveMessage=" "+improved.message;}
      if(options.autoMixSelect&&!options.compareCompositions){const selection=await selectProductionMix(finalTracks,result,t=>renderStudioMix(t,target,{}),profile=>setAutoReport("Probando balance "+(profile==="club"?"urbano":"natural")+"…"));result=selection.result;finalTracks=selection.tracks;improveMessage+=" "+selection.message;}
      const title=(options.voices[0]?.file.name??options.backing?.name??options.genre).replace(/\.[^.]+$/,"").slice(0,90);
      const p:MixProject={version:1,id:crypto.randomUUID(),name:(title+" · "+(options.compareCompositions?COMPOSITION_NAMES[options.composition??"classic"]:"Producción ZK")).slice(0,120),updatedAt:Date.now(),tracks:finalTracks,master:target,tempo:r.rhythm.bpm,grid:"beat",groups:{},lyrics:options.lyrics??""};

      const report="Canción producida y proyecto guardado · "+["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"][r.key.root]+" "+(r.key.scale==="major"?"mayor":"menor")+" · "+r.voices.length+" voces · "+r.regions+" regiones detectadas · "+r.corrected+" correcciones · "+r.rhythm.bpm+" BPM"+(r.rhythm.automatic?" estimados · entrada "+r.rhythm.phase.toFixed(3)+" s · ajuste de rejilla "+Math.round(r.rhythm.confidence*100)+"%":" elegidos (sin ajuste automático de entrada)")+(r.phraseReport.moved?" · "+r.phraseReport.moved+" frases ajustadas (máx. "+r.phraseReport.maxShiftMs.toFixed(0)+" ms)":"")+(r.flowReport?" · Flow: "+r.flowReport.softenedNotes+" notas suavizadas, "+r.flowReport.removedHats+" hi-hats reducidos, "+r.flowReport.responseHats+" respuestas de hi-hat, "+r.flowReport.responseNotes+" respuestas melódicas":"")+(r.songEnergyReport?.status==="adaptive"?" · Estructura por actividad: "+r.songEnergyReport.spaceBars+" compases de espacio, "+r.songEnergyReport.verseBars+" moderados, "+r.songEnergyReport.liftBars+" intensos · "+r.songEnergyReport.transitions+" transiciones":r.songEnergyReport?" · Estructura original conservada (contraste vocal insuficiente)":"")+(r.harmonicReport?" · Acordes: "+r.harmonicReport.chordChanges+" cambios · "+r.harmonicReport.supportedBars+" compases con evidencia vocal"+(r.harmonicReport.matchedPercent===null?" · progresión de estilo":" · "+r.harmonicReport.matchedPercent+"% coincidencia de notas claras")+" · "+r.harmonicReport.fallbackBars+" compases de respaldo":"")+(r.neuralReports.length?" · Neural Voice: "+r.neuralReports.filter(n=>n.status==="accepted").length+"/"+r.neuralReports.length+" voces aceptadas; "+r.neuralReports.filter(n=>n.status!=="accepted").length+" sin limpieza neuronal"+(r.neuralReports.some(n=>n.status==="too-long")?" (límite 30 s)":"")+(r.neuralReports.some(n=>n.status==="unavailable")?" (motor no disponible en alguna toma)":""):"")+(r.adaptivePitchReports.length?" · Afinación adaptativa: "+r.adaptivePitchReports.reduce((n,p)=>n+p.planned,0)+" ajustes propuestos · "+r.adaptivePitchReports.reduce((n,p)=>n+p.shortOrUncertain+p.ambiguous+p.withinTolerance,0)+" regiones conservadas · desplazamiento máximo propuesto "+Math.max(...r.adaptivePitchReports.map(p=>p.maxShiftCents)).toFixed(0)+" cents":"")+(r.vocalQualityReports.length?" · Control vocal: "+r.vocalQualityReports.filter(q=>q.status==="accepted").length+"/"+r.vocalQualityReports.length+" acabados validados"+(r.vocalQualityReports.some(q=>q.status!=="accepted")?" · "+r.vocalQualityReports.filter(q=>q.status!=="accepted").length+" voces conservadas sin acabado ("+[...new Set(r.vocalQualityReports.filter(q=>q.status!=="accepted").map(q=>q.reason))].join("; ")+")":""):"")+(r.vocalFxPlans.some(Boolean)?" · Vocal FX: "+r.vocalFxPlans.filter(Boolean).length+" perfiles editables · "+r.vocalFxPlans.filter(p=>p?.measured).length+" analizados":"")+(r.mixSpaceReport?.status==="adjusted"?" · Espacio espectral: EQ inicial del instrumental ("+r.mixSpaceReport.eq.mid.toFixed(1)+" dB en 2,4 kHz; "+r.mixSpaceReport.eq.low.toFixed(1)+" dB en 320 Hz)":r.mixSpaceReport?.status==="clear"?" · Espacio espectral: sin recorte recomendado":"")+(r.deessDb>.1?" · de-esser "+r.deessDb.toFixed(1)+" dB":"")+(r.duckDb>.1?" · espacio vocal "+r.duckDb.toFixed(1)+" dB":"")+(r.parts.length?" · 3 pistas de instrumental":options.splitBeat&&options.mode!=="existing"?" · instrumental estéreo por límite de memoria":"")+(r.vocalRidePlans.some(p=>p&&p.adjusted>0)?" · Vocal Ride: "+r.vocalRidePlans.reduce((sum,p)=>sum+(p?.adjusted??0),0)+" frases con automatización editable":"")+(layerBalance.report.status==="adjusted"?" · Balance de coros: reducción inicial hasta "+layerBalance.report.reductionDb.toFixed(1)+" dB":"")+(r.double?" · doble estéreo":"")+(r.harmony?" · armonía "+r.harmonyNotes+" notas":options.harmony&&options.harmony!=="off"?" · sin notas claras para armonía":"")+(result.master?.outputLufs!=null?" · master "+result.master.outputLufs.toFixed(1)+" LUFS estimados":"")+". Revisa la preescucha."+improveMessage;
      return {style:options.composition??"classic",project:p,result,report,harmonicReport:r.harmonicReport};
  }
  async function saveProduction(candidate:CompositionCandidate){
    const {project:p,result,report}=candidate;
    await saveProject(p);applyProject(p);setSelectedProject(p.id!);setPreview(result);setDirty(false);setProjectDirty(false);setCompositions([]);try{setProjectList(await listProjects());}catch{}
    setAutoReport(report);
  }
  async function chooseComposition(style:CompositionStyle){
    const candidate=compositions.find(c=>c.style===style);if(!candidate||lock.current||busy||playing||tracks.length)return;
    lock.current=true;setBusy(true);setError("");
    try{await saveProduction(candidate);onSignatureChoice?.({kind:"composition",value:style});}catch(e){setError(e instanceof Error?e.message:"No se pudo guardar la composición.");}finally{lock.current=false;setBusy(false);}
  }
  async function autoProduce(options:VoiceProductionOptions){
    if(lock.current||busy||playing||tracks.length)return;
    lock.current=true;setBusy(true);setError("");setCompositions([]);setCompositionFailures([]);setAutoReport("Analizando fuentes y preparando producción…");
    try{
      const seed=Date.now()>>>0;
      if(options.compareCompositions){
        const {versions,failures}=await buildCompositionBatch(style=>buildProduction({...options,composition:style},seed),(style,i)=>setAutoReport("Composición "+(i+1)+"/3 · "+COMPOSITION_NAMES[style]+"…"));
        if(!versions.length)throw Error("No se pudo producir ningún arreglo. Comprueba la fuente de audio, duración y recursos disponibles.");
        const review=reviewCompositions(versions),recommended=versions.find(v=>v.style===review.recommended);
        if(!failures.length&&options.autoSelectComposition&&recommended){await saveProduction({...recommended,report:recommended.report+" Selección técnica automática: "+COMPOSITION_NAMES[recommended.style]+". "+review.reason});}
        else{setCompositionFailures(failures);setCompositions(versions);setAutoReport(failures.length?versions.length+" de 3 composiciones listas. Selección manual: hubo variantes que no se completaron.":"3 composiciones listas. Elige cuál guardar.");}
      }else await saveProduction(await buildProduction(options,seed));
    }catch(e){setAutoReport("");setError(e instanceof Error?e.message:"No se pudo producir la canción.");}finally{lock.current=false;setBusy(false);}
  }
  const consumedProduction=useRef<string|null>(null);
  useEffect(()=>{
    if(!pendingProduction||consumedProduction.current===pendingProduction.id||!recoveryLoaded||busy||playing||tracks.length)return;
    consumedProduction.current=pendingProduction.id;
    onProductionConsumed?.();
    void autoProduce(pendingProduction.options);
    // A request is consumed exactly once, after storage initialization.
  },[pendingProduction,recoveryLoaded,busy,playing,tracks.length]);
  async function sendToRecorder(){
    if(!onUseBacking||lock.current||busy||playing||!tracks.length)return;
    lock.current=true;setBusy(true);setError("");setProjectMessage("");
    try{
      // Render without mastering so monitoring keeps room for the vocal.
      const backing=await renderStudioMix(tracks,"off",groups);
      const p=currentProject();await saveProject(p);
      setProjectId(p.id);setSelectedProject(p.id);setProjectName(p.name);setProjectDirty(false);
      if(recoveryReady.current&&!recovery){try{await discardRecovery();}catch{setRecoveryState("Proyecto guardado; no se pudo limpiar el respaldo.");}}
      try{setProjectList(await listProjects());}catch{}
      setProjectMessage("Proyecto guardado localmente.");
      const name=p.name.trim().replace(/[\\/:*?"<>|]/g,"_").slice(0,100)||"Instrumental";
      await onUseBacking(backing.blob,name+" · Base.wav",tempo);
      onClose();
    }catch(e){setError(e instanceof Error?e.message:"No se pudo preparar la base de grabación.");}
    finally{lock.current=false;setBusy(false);}
  }
  const total=Math.max(0,...tracks.map(t=>t.offset+clipLength(t)));
  const timelineSpan=drag.current?.span??Math.min(300,Math.max(5,Math.ceil(total*1.5/5)*5));
  return <section className="panel mix-studio" aria-label="Mezclador multipista">
    <div className="panel-heading"><div><p className="eyebrow">05 · ESTUDIO MULTIPISTA</p><h2>Mezclador multipista</h2></div><button className="ghost-button" disabled={busy} onClick={()=>void closeMixer()}>Cerrar mezclador</button></div>
    <StudioTransport groups={groups} tempo={tempo} tracks={tracks} duration={tracks.length?total:0} disabled={busy} onTime={setPlayhead} onPlaying={setPlaying} onMeters={setMeters}/>
    <div className="japan-mix-overview">
      <MixerDesk groups={groups} tempo={tempo} grid={grid} tracks={tracks} meters={meters} playhead={playhead} span={timelineSpan} disabled={busy} onChange={update} onInspect={inspectTrack}/>
      {autoReport&&<section className="creative-assist producer-result" aria-label="Resultado de producción automática"><header><div><p className="eyebrow">ZK / RESULTADO · 楽曲</p><h3>{preview&&!dirty?"Tu canción está lista":busy?"Produciendo tu canción":"Producción automática"}</h3></div><span className="chip">{busy?"Procesando":preview&&!dirty?"Master listo":"Revisión"}</span></header><p role="status">{autoReport}</p>{preview&&url&&<div className="editor-preview japan-master-player"><div className="japan-cover" aria-hidden="true"><strong>ZK</strong><small>音楽</small></div><div className="japan-master-audio"><strong>{projectName}</strong><audio aria-label="Escuchar canción producida" controls src={url} preload="metadata"/><small>{dirty?"Mezcla anterior · vuelve a procesar":`Pico ${preview.stats.peakDb.toFixed(1)} dBFS · RMS ${preview.stats.rmsDb.toFixed(1)} dBFS · ajuste de pico ${preview.attenuationDb.toFixed(1)} dB`}</small></div></div>}{preview&&!dirty&&tracks.length>0&&<div className="editor-actions"><button className="primary-button" disabled={busy||playing} onClick={()=>void render(false,true)}>Descargar canción WAV</button><button className="ghost-button" disabled={busy||playing} onClick={()=>document.querySelector(".mix-studio .editor-preview audio")?.scrollIntoView({block:"center"})}>Ver reproductor</button></div>}</section>}
    </div>
    {tracks.length>0&&<HitLabPanel versions={hitVersions} busy={busy||playing} duration={Math.max(...tracks.map(t=>t.offset+clipLength(t)))} canRun={!!projectId&&!projectDirty} canSave={!!projectId&&!projectDirty} status={hitStatus} onRun={()=>void generateHitVersions()} onChoose={p=>void chooseHitVersion(p)} onDiscard={()=>{setHitVersions([]);setHitStatus("");}}/>}
    {guided&&<section className="studio-guide" aria-label="Producción guiada"><p className="eyebrow">ZK / QUICK PRODUCTION</p><h3>Prepara tu mezcla</h3><p className="quality-note">{tracks.length?`${tracks.length} pistas listas. Usa una sola versión de cada toma para evitar duplicar la voz.`:"Añade tomas guardadas o importa audio desde los controles de abajo."} El balance automático solo modifica volumen; conserva tus efectos.</p><div className="editor-actions"><button className="ghost-button" disabled={busy||playing||tracks.length>=MAX_TRACKS} onClick={()=>{setBeatLab(true);requestAnimationFrame(()=>beatRegion.current?.scrollIntoView({block:"start",behavior:"instant"}));}}>Crear base musical</button><button className="primary-button" disabled={busy||playing||!tracks.length} onClick={()=>void applySmartMix(true)}>Balance rápido de pistas</button><button className="ghost-button" disabled={busy||playing||!tracks.length} onClick={()=>void render(false,false,"balanced")}>Preescuchar master equilibrado</button><button className="ghost-button" disabled={busy||playing||!tracks.length||dirty||!preview} onClick={()=>void render(false,true)}>Descargar mezcla revisada</button></div>{mixReport&&<p>{mixReport}</p>}<small>Preescucha y revisa el resultado antes de descargar. Los parámetros avanzados siguen disponibles.</small></section>}
    {!tracks.length&&compositions.length>0&&<CompositionLab versions={compositions} failures={compositionFailures} busy={busy||playing} onChoose={s=>void chooseComposition(s)} onDiscard={()=>{setCompositions([]);setCompositionFailures([]);setAutoReport("");}}/>}
    {!tracks.length&&<VoiceProducer takes={takes} disabled={busy||playing||compositions.length>0} onProduce={options=>void autoProduce(options)}/>}

    {tracks.length>0&&<details className="creative-assist" open={!!projectLyrics||undefined}><summary>Letra y notas de canción</summary><label className="control"><span><strong>Letra guardada con el proyecto</strong></span><textarea aria-label="Letra del proyecto guardado" rows={6} maxLength={12000} value={projectLyrics} disabled={busy} onChange={e=>{setProjectLyrics(e.target.value);setProjectDirty(true);}}/></label></details>}
    <p className="quality-note">Hasta {MAX_TRACKS} pistas, 5 minutos, render estéreo de 48 kHz y WAV de 24 bits. Las tomas originales permanecen intactas. Instrumental y acapella usan grupos asignados, respetan mute, ignoran solo, conservan duración completa y aplican efectos, faders y protección de picos sin masterización. Las pistas sin grupo se excluyen. Stem WAV exporta cada clip alineado desde cero, con recortes y fundidos, antes de ecualización, compresión, volumen, panorámica y master.</p>
    <div className="studio-capacity" aria-label="Capacidad del proyecto"><div><strong>{tracks.length}/{MAX_TRACKS} pistas</strong><progress aria-label="Pistas utilizadas" max={MAX_TRACKS} value={tracks.length}/></div><div><strong>{(tracks.reduce((n,t)=>n+t.blob.size,0)/1048576).toFixed(1)} / 128 MiB de archivos</strong><progress aria-label="Memoria de archivos" max={MAX_PROJECT_BYTES} value={tracks.reduce((n,t)=>n+t.blob.size,0)}/></div><small>El audio decodificado tiene un presupuesto separado; los proyectos largos con muchas pistas pueden requerir reducir clips o exportar por partes.</small></div>
    <div ref={projectRegion} className="studio-anchor"><div className="mix-project-bar"><label className="control"><span><strong>Proyecto local</strong><output>{projectDirty?"Sin guardar":" "}</output></span><input aria-label="Nombre del proyecto" maxLength={120} value={projectName} disabled={busy} onChange={e=>{setProjectName(e.target.value);setProjectDirty(true);}}/></label><button className="ghost-button" disabled={busy||!tracks.length} onClick={()=>void projectAction(true)}>Guardar proyecto</button><button className="ghost-button" disabled={busy||!tracks.length} onClick={()=>void projectAction(true,true)}>Guardar copia del proyecto</button><button className="ghost-button" disabled={busy} onClick={()=>{if(!projectDirty||window.confirm("¿Reemplazar los cambios sin guardar por el proyecto local?"))void projectAction(false);}}>Cargar proyecto</button></div>
    <div className="mix-project-bar"><label className="control"><span><strong>Proyectos guardados</strong></span><select aria-label="Proyectos guardados" value={selectedProject} disabled={busy} onChange={e=>setSelectedProject(e.target.value)}><option value="">Seleccionar proyecto</option>{projectList.map(p=><option key={p.id} value={p.id}>{p.name} · {p.trackCount} pistas</option>)}</select></label><button className="ghost-button" disabled={busy} onClick={()=>void newProject()}>Nuevo proyecto</button><button className="ghost-button danger-button" disabled={busy||!selectedProject} onClick={()=>void removeProject()}>Eliminar proyecto</button></div>
    <div className="mix-project-bar"><button className="ghost-button" disabled={busy||!tracks.length} onClick={exportProject}>Exportar proyecto .zkmix</button><label className="control"><span><strong>Importar proyecto</strong></span><input aria-label="Importar proyecto ZK" type="file" accept=".zkmix" disabled={busy} onChange={e=>{void importProject(e.target.files?.[0]);e.target.value="";}}/></label></div>
    </div>{recovery&&<div className="recovery-banner"><strong>Se encontró una sesión sin guardar: {recovery.name}</strong><span>{new Date(recovery.updatedAt).toLocaleString("es-CL")} · {recovery.tracks.length} pistas</span><div className="editor-actions"><button className="primary-button" disabled={busy} onClick={restoreRecovery}>Recuperar sesión</button><button className="ghost-button" disabled={busy} onClick={()=>{if(window.confirm("¿Eliminar únicamente el respaldo de recuperación?"))void discardRecovery().catch(()=>setRecoveryState("No se pudo eliminar el respaldo."));}}>Descartar respaldo</button></div></div>}
    {recoveryState&&<small role="status">{recoveryState}</small>}
    {projectMessage&&<p role="status">{projectMessage}</p>}
    <div className="mix-add"><label className="control"><span><strong>Toma guardada</strong></span><select aria-label="Toma para mezclar" value={selected} disabled={busy||tracks.length>=MAX_TRACKS} onChange={e=>setSelected(e.target.value)}><option value="">Seleccionar toma</option>{takes.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      <button className="ghost-button" disabled={busy||!selected||tracks.length>=MAX_TRACKS} onClick={()=>{const t=takes.find(t=>t.id===selected);if(t)add([t]);}}>Añadir toma</button>
      <label className="control"><span><strong>Importar audio</strong></span><input aria-label="Importar pistas" type="file" multiple accept="audio/*" disabled={busy||tracks.length>=MAX_TRACKS} onChange={e=>{void importFiles(e.target.files);e.target.value="";}}/></label></div>
    <div ref={beatRegion} className="studio-anchor beat-region">{!beatLab&&<button className="ghost-button" disabled={busy||playing||tracks.length>=MAX_TRACKS} onClick={()=>setBeatLab(true)}>Abrir Beat Lab</button>}
    {beatLab&&<BeatSequencer onBusyChange={setBeatBusy} disabled={operationBusy||playing||tracks.length>=MAX_TRACKS} onAdd={item=>{if(!tracks.length)setTempo(item.bpm);add([item]);setBeatLab(false);}} onClose={()=>setBeatLab(false)}/>}</div>
    {onUseBacking&&<section className="creative-assist" aria-label="Instrumental para grabar"><h3>Grabar encima de esta mezcla</h3><small>Renderiza las pistas audibles sin masterización, guarda el proyecto y carga el WAV en el grabador. Si ya tienes voces en la mezcla, siléncialas primero. Luego podrás cargar el proyecto guardado para añadir la nueva toma.</small><button className="primary-button" disabled={busy||playing||!tracks.length} onClick={()=>void sendToRecorder()}>Usar mezcla como instrumental</button></section>}
    <div className="editor-actions"><button className="ghost-button" disabled={busy||playing||!history.past.length} onClick={()=>historyAction(false)}>Deshacer</button><button className="ghost-button" disabled={busy||playing||!history.future.length} onClick={()=>historyAction(true)}>Rehacer</button><small>Historial de cambios de pistas · 24 pasos</small></div>

    {tracks.length>0&&<section className="creative-assist" aria-label="Mezcla asistida"><p className="eyebrow">ZK SMART MIX / LOCAL</p><h3>Balance inicial de mezcla</h3><p className="quality-note">Analiza picos y RMS activo del audio recortado, sin subir archivos. Los roles son sugeridos por nombre y puedes corregirlos. No sustituye una mezcla final; conserva panorámica, automatización, recortes y audio original.</p><div className="controls-grid"><label className="control"><span><strong>Estilo de mezcla</strong></span><select aria-label="Estilo de mezcla asistida" disabled={busy||playing} value={mixStyle} onChange={e=>setMixStyle(e.target.value as MixStyle)}>{MIX_STYLES.map(s=><option key={s} value={s}>{MIX_STYLE_NAMES[s]}</option>)}</select></label>{tracks.map((t,i)=><label className="control" key={t.id}><span><strong>{t.name}</strong></span><select aria-label={`Rol de mezcla pista ${i+1}`} disabled={busy||playing} value={mixRoles[t.id]??inferMixRole(t.name)} onChange={e=>setMixRoles(old=>({...old,[t.id]:e.target.value as MixRole}))}>{MIX_ROLES.map(r=><option key={r} value={r}>{MIX_ROLE_NAMES[r]}</option>)}</select></label>)}</div><label className="toggle-row"><input type="checkbox" checked={applyFx} disabled={busy||playing} onChange={e=>setApplyFx(e.target.checked)}/><span>Reemplazar también EQ y compresión con presets del rol</span></label><button className="primary-button" disabled={busy||playing} onClick={()=>void applySmartMix()}>Analizar y ajustar mezcla</button>{mixReport&&<p role="status">{mixReport}</p>}</section>}
    <section className="creative-assist" aria-label="Grupos de mezcla"><p className="eyebrow">ZK MIX / GROUP CONTROL</p><h3>Grupos de mezcla</h3><div className="controls-grid">{GROUPS.map(g=>{const state=groups[g]??{gainDb:0,mute:false},count=tracks.filter(t=>t.group===g).length;return <div className="control" key={g}><span><strong>{GROUP_NAMES[g]}</strong><output>{state.gainDb} dB · {count}</output></span><input type="range" min={-24} max={6} step={.5} aria-label={`Volumen grupo ${GROUP_NAMES[g]}`} disabled={busy} value={state.gainDb} onChange={e=>updateGroup(g,{gainDb:+e.target.value})}/><label className="toggle-row"><input type="checkbox" aria-label={`Silenciar grupo ${GROUP_NAMES[g]}`} checked={state.mute} disabled={busy} onChange={e=>updateGroup(g,{mute:e.target.checked})}/>Silenciar grupo</label></div>})}</div><small>Asigna pistas a grupos para ajustar su volumen conjunto sin cambiar sus faders. Los grupos afectan la reproducción y la mezcla final; no los stems pre-fader. Los ajustes de grupo se guardan en el proyecto.</small></section>
    {tracks.length>0&&<MixCommandPanel tracks={tracks} roles={mixRoles} disabled={busy||playing} onApply={plan=>{if(lock.current||busy||playing)return;const patches=new Map(plan.patches.map(p=>[p.id,p.patch]));setTracks(old=>old.map(t=>patches.has(t.id)?{...t,...patches.get(t.id)}:t));setDirty(true);setProjectDirty(true);}}/>}

    <div className="timeline-ruler"><span>0 s</span><span>{(timelineSpan/2).toFixed(1)} s</span><span>{timelineSpan} s</span></div>
    <section className="creative-assist" aria-label="Cuadrícula musical"><p className="eyebrow">ZK ARRANGEMENT / GRID</p><div className="controls-grid"><label className="control"><span><strong>Tempo del proyecto</strong><output>{tempo} BPM</output></span><input aria-label="Tempo del proyecto" type="range" min={60} max={200} value={tempo} disabled={busy||playing} onChange={e=>{setTempo(+e.target.value);setProjectDirty(true);}}/></label><label className="control"><span><strong>Ajuste de clips</strong></span><select aria-label="Cuadrícula de clips" value={grid} disabled={busy||playing} onChange={e=>{setGrid(e.target.value as GridMode);setProjectDirty(true);}}><option value="seconds">0,1 segundos</option><option value="bar">Compás · 4/4</option><option value="beat">Negra · 1/4</option><option value="half">Corchea · 1/8</option><option value="quarter">Semicorchea · 1/16</option><option value="free">Libre · 0,01 s</option></select></label><output aria-label="Posición musical">{musicalPosition(playhead,tempo)} · compás.pulso.paso</output></div><small>El tempo define la regla y la rejilla, no cambia la velocidad ni la afinación de archivos existentes. El ajuste afecta arrastre y flechas.</small></section>
    {grid!=="seconds"&&grid!=="free"&&<div className="timeline-ruler musical-ruler" aria-label="Regla de compases">{timelineTicks(timelineSpan,tempo).map(t=><span style={{left:`${t.seconds/timelineSpan*100}%`}} key={t.seconds}>C{t.label}</span>)}</div>}
    {tracks.map((t,i)=><article key={t.id} ref={node=>{if(node)trackRegions.current.set(t.id,node);else trackRegions.current.delete(t.id);}} tabIndex={-1} aria-label={`Editor de pista ${i+1}`} className={`mix-track track-tone-${i%5} studio-anchor`}>
      <div className="mix-track-title"><strong>{i+1}. {t.name}</strong><div><button className="ghost-button" aria-label={`Silenciar pista ${i+1}`} aria-pressed={t.mute} disabled={busy} onClick={()=>update(t.id,{mute:!t.mute})}>M</button><button className="ghost-button" aria-label={`Solo pista ${i+1}`} aria-pressed={t.solo} disabled={busy} onClick={()=>update(t.id,{solo:!t.solo})}>S</button><button className="ghost-button danger-button" disabled={busy} aria-label={`Quitar pista ${i+1}`} onClick={()=>{setTracks(old=>old.filter(x=>x.id!==t.id));setDirty(true);setProjectDirty(true);}}>×</button></div></div>
      <div className="track-level"><span>Señal post-fader</span><div className="track-meter" role="meter" aria-label={`Nivel pista ${i+1}`} aria-valuemin={-90} aria-valuemax={24} aria-valuenow={Math.round(Math.min(24,meters[t.id]??METER_FLOOR)*10)/10}><i className={(meters[t.id]??METER_FLOOR)>=0?"peak-over":""} style={{width:`${meterFraction(meters[t.id]??METER_FLOOR)*100}%`}}/></div><output>{(meters[t.id]??METER_FLOOR)<=-89.9?"−∞":(meters[t.id]??METER_FLOOR).toFixed(1)} dBFS{(meters[t.id]??METER_FLOOR)>=0?" · sobre 0":""}</output></div>
      <label className="control"><span><strong>Grupo de mezcla</strong></span><select aria-label={`Grupo pista ${i+1}`} disabled={busy} value={t.group??""} onChange={e=>update(t.id,{group:e.target.value?e.target.value as Group:undefined})}><option value="">Sin grupo</option>{GROUPS.map(g=><option key={g} value={g}>{GROUP_NAMES[g]}</option>)}</select></label>
      <div className="track-organize"><label className="control"><span><strong>Nombre de pista</strong></span><input aria-label={`Nombre pista ${i+1}`} maxLength={180} value={t.name} disabled={busy} onChange={e=>update(t.id,{name:e.target.value})}/></label><button className="ghost-button" aria-label={`Duplicar pista ${i+1}`} disabled={busy||playing||!canDuplicate(tracks,t)} onClick={()=>duplicate(t)}>Duplicar</button><button className="ghost-button" aria-label={`Subir pista ${i+1}`} disabled={busy||playing||i===0} onClick={()=>reorder(t,-1)}>↑</button><button className="ghost-button" aria-label={`Bajar pista ${i+1}`} disabled={busy||playing||i===tracks.length-1} onClick={()=>reorder(t,1)}>↓</button></div>
      <div className={`mix-timeline ${grid!=="seconds"&&grid!=="free"?"musical-grid":""}`} style={grid!=="seconds"&&grid!=="free"?{backgroundSize:`${240/tempo/timelineSpan*100}% 100%`}:undefined} aria-label={`Pista ${i+1}: ${t.offset.toFixed(2)} segundos`}>
        <span role="slider" tabIndex={busy||playing?-1:0} aria-label={`Mover pista ${i+1}`} aria-valuemin={0} aria-valuemax={Math.max(0,300-clipLength(t))} aria-valuenow={t.offset} aria-disabled={busy||playing}
          className="timeline-clip" style={{left:`${(drag.current?.id===t.id&&dragOffset!==null?dragOffset:t.offset)/timelineSpan*100}%`,width:`${clipLength(t)/timelineSpan*100}%`,opacity:audibleTracks(tracks,groups).some(x=>x.id===t.id)?1:.25}}
          onPointerDown={e=>{if(busy||playing)return;e.currentTarget.setPointerCapture(e.pointerId);drag.current={id:t.id,x:e.clientX,offset:t.offset,width:e.currentTarget.parentElement!.getBoundingClientRect().width,span:timelineSpan};dragPreview.current=t.offset;setDragOffset(t.offset);}}
          onPointerMove={e=>{const d=drag.current;if(!d||d.id!==t.id)return;const raw=d.offset+(e.clientX-d.x)/Math.max(1,d.width)*d.span;dragPreview.current=snapOffset(raw,grid,tempo,Math.max(0,300-clipLength(t)));setDragOffset(dragPreview.current);}}
          onPointerUp={()=>{const next=dragPreview.current;drag.current=null;dragPreview.current=null;setDragOffset(null);if(next!==null&&next!==t.offset)update(t.id,{offset:next});}} onPointerCancel={()=>{drag.current=null;dragPreview.current=null;setDragOffset(null);}}
          onKeyDown={e=>{if(busy||playing||!["ArrowLeft","ArrowRight"].includes(e.key))return;e.preventDefault();update(t.id,{offset:snapOffset(t.offset+(e.key==="ArrowRight"?1:-1)*gridSeconds(grid,tempo)*(e.shiftKey?(grid==="seconds"?10:grid==="free"?100:4):1),grid,tempo,Math.max(0,300-clipLength(t)))});}}>
          {t.peaks&&<span className="clip-waveform" aria-hidden="true">{t.peaks.filter((_,i)=>{const sec=(i+.5)*t.duration/t.peaks!.length;return sec>=(t.trimStart??0)&&sec<=(t.trimEnd??t.duration);}).map((peak,j)=><i key={j} style={{height:`${Math.max(6,peak*100)}%`}}/>)}</span>}
          <small>{t.name}</small>
        </span><i className="timeline-playhead" style={{left:`${Math.min(100,playhead/timelineSpan*100)}%`}}/>
      </div>
      <div className="clip-edit-row">
        <label className="control"><span><strong>Recorte inicial</strong><output>{(t.trimStart??0).toFixed(2)} s</output></span><input aria-label={`Recorte inicial pista ${i+1}`} type="number" min={0} max={Math.max(0,(t.trimEnd??t.duration)-.01)} step={.01} value={t.trimStart??0} disabled={busy||playing} onChange={e=>update(t.id,{trimStart:Math.max(0,Math.min((t.trimEnd??t.duration)-.01,+e.target.value||0))})}/></label>
        <label className="control"><span><strong>Recorte final</strong><output>{(t.trimEnd??t.duration).toFixed(2)} s</output></span><input aria-label={`Recorte final pista ${i+1}`} type="number" min={Math.min(t.duration,(t.trimStart??0)+.01)} max={Math.min(t.duration,300-t.offset+(t.trimStart??0))} step={.01} value={t.trimEnd??t.duration} disabled={busy||playing} onChange={e=>update(t.id,{trimEnd:Math.max(Math.min(t.duration,(t.trimStart??0)+.01),Math.min(t.duration,300-t.offset+(t.trimStart??0),+e.target.value||0))})}/></label>
        <button className="ghost-button" disabled={busy||playing||!canDuplicate(tracks,t)||playhead<=t.offset+.01||playhead>=t.offset+clipLength(t)-.01} onClick={()=>splitTrack(t)}>Dividir en cursor</button>
        <button className="ghost-button" disabled={busy||playing} aria-label={`Alinear pista ${i+1} al cursor`} onClick={()=>align(t,snapOffset(playhead,grid,tempo,Math.max(0,300-clipLength(t))))}>Alinear al cursor</button>
        <button className="ghost-button" disabled={busy||playing} aria-label={`Ajustar pista ${i+1} a cuadrícula`} onClick={()=>align(t,snapOffset(t.offset,grid,tempo,Math.max(0,300-clipLength(t))))}>Cuantizar inicio</button>
        <button className="ghost-button" disabled={busy||playing} onClick={()=>update(t.id,{trimStart:undefined,trimEnd:undefined,fadeIn:undefined,fadeOut:undefined,offset:Math.min(t.offset,300-t.duration)})}>Restaurar clip</button>
        <button className="ghost-button" aria-label={`Exportar stem pista ${i+1}`} disabled={busy||playing} onClick={()=>void downloadStem(t,i)}>Stem WAV</button>
      </div>
      <div className="clip-edit-row">
        {(["fadeIn","fadeOut"] as const).map(key=><label className="control" key={key}><span><strong>{key==="fadeIn"?"Fundido entrada":"Fundido salida"}</strong><output>{(t[key]??0).toFixed(2)} s</output></span><input aria-label={`${key==="fadeIn"?"Fundido entrada":"Fundido salida"} pista ${i+1}`} type="number" min={0} max={5} step={.01} value={t[key]??0} disabled={busy||playing} onChange={e=>update(t.id,{[key]:Math.max(0,Math.min(5,+e.target.value||0))})}/></label>)}
        <small>Los fundidos se ajustan al largo del clip si se superponen.</small>
      </div>
      <div className="clip-edit-row" aria-label={`Repetición de pista ${i+1}`}>
        <label className="control"><span><strong>Copias consecutivas</strong></span><select aria-label={`Repeticiones pista ${i+1}`} value={Math.min(repeatCounts[t.id]??1,repeatCapacity(tracks,t))} disabled={busy||playing||repeatCapacity(tracks,t)===0} onChange={e=>setRepeatCounts(old=>({...old,[t.id]:+e.target.value}))}>{repeatCapacity(tracks,t)===0?<option value={0}>Sin espacio</option>:Array.from({length:repeatCapacity(tracks,t)},(_,j)=><option key={j+1} value={j+1}>{j+1}</option>)}</select></label>
        <button className="ghost-button" aria-label={`Repetir pista ${i+1}`} disabled={busy||playing||repeatCapacity(tracks,t)===0} onClick={()=>repeat(t,Math.min(repeatCounts[t.id]??1,repeatCapacity(tracks,t)))}>Repetir clip</button><small>Copias editables al final del clip, sin alterar su audio. Cada copia ocupa una pista; se pueden deshacer juntas.</small>
      </div>
      <div className="controls-grid">
        <label className="control"><span><strong>Volumen</strong><output>{t.gainDb} dB</output></span><input type="range" min={-36} max={12} step={.5} value={t.gainDb} disabled={busy} onChange={e=>update(t.id,{gainDb:+e.target.value})}/></label>
        <label className="control"><span><strong>Panorámica</strong><output>{t.pan===0?"Centro":t.pan<0?`L ${Math.round(-t.pan*100)}`:`R ${Math.round(t.pan*100)}`}</output></span><input type="range" min={-1} max={1} step={.01} value={t.pan} disabled={busy} onChange={e=>update(t.id,{pan:+e.target.value})}/></label>
        <label className="control"><span><strong>Inicio (s)</strong><output>{t.offset.toFixed(2)}</output></span><input type="number" min={0} max={Math.max(0,300-clipLength(t))} step={.01} value={t.offset} disabled={busy||playing} onChange={e=>update(t.id,{offset:Math.max(0,Math.min(300-clipLength(t),+e.target.value||0))})}/></label>
      </div>
      <details className="track-eq"><summary>Ecualizador de pista {i+1}</summary><ParametricEq eq={t.eq??FLAT_EQ} index={i+1} disabled={busy||playing} onChange={next=>update(t.id,{eq:next})}/><div className="controls-grid">
        {(["low","mid","high"] as const).map(key=><label className="control" key={key}><span><strong>{key==="low"?"Graves":key==="mid"?"Medios":"Agudos"}</strong><output>{(t.eq??FLAT_EQ)[key]} dB</output></span><input aria-label={`${key==="low"?"Graves":key==="mid"?"Medios":"Agudos"} pista ${i+1}`} type="number" min={-12} max={12} step={.5} disabled={busy||playing} value={(t.eq??FLAT_EQ)[key]} onChange={e=>update(t.id,{eq:{...(t.eq??FLAT_EQ),[key]:Math.max(-12,Math.min(12,+e.target.value||0))}})}/></label>)}
        <label className="control"><span><strong>Filtro pasa-altos</strong></span><select aria-label={`Pasa-altos pista ${i+1}`} disabled={busy||playing} value={(t.eq??FLAT_EQ).highpass} onChange={e=>update(t.id,{eq:{...(t.eq??FLAT_EQ),highpass:+e.target.value}})}>{[0,40,60,80,100,120,150,200,250].map(f=><option key={f} value={f}>{f===0?"Desactivado":`${f} Hz`}</option>)}</select></label>
        <button className="ghost-button" disabled={busy||playing} onClick={()=>update(t.id,{eq:undefined})}>Restablecer EQ</button>
      </div><small>Detén la reproducción para modificar el EQ. Se aplica al render de mezcla, no al stem pre-EQ.</small></details>
      <details className="track-eq"><summary>Compresor de pista {i+1}</summary>
        <label className="toggle-row"><input type="checkbox" aria-label={`Activar compresor pista ${i+1}`} disabled={busy||playing} checked={!!t.compressor} onChange={e=>update(t.id,{compressor:e.target.checked?{threshold:-18,ratio:3,attack:10,release:100,makeup:0}:undefined})}/><span>Compresión de dinámica enlazada</span></label>
        {t.compressor&&<div className="controls-grid">{([
          ["threshold","Umbral",-60,0,1,"dBFS"],["ratio","Ratio",1,20,.5,":1"],["attack","Ataque",1,100,1,"ms"],["release","Liberación",20,500,5,"ms"],["makeup","Ganancia de salida",0,12,.5,"dB"]
        ] as [keyof TrackCompressor,string,number,number,number,string][]).map(([key,label,min,max,step,unit])=><label className="control" key={key}><span><strong>{label}</strong><output>{t.compressor![key]} {unit}</output></span><input aria-label={`${label} compresor pista ${i+1}`} type="number" min={min} max={max} step={step} disabled={busy||playing} value={t.compressor![key]} onChange={e=>update(t.id,{compressor:{...t.compressor!,[key]:Math.max(min,Math.min(max,+e.target.value||0))}})}/></label>)}</div>}
        <small>Compresor de pico sin anticipación, después del EQ y antes del fader. No es un limitador. Ajustes guardados en el proyecto; detén el transporte para modificarlos.</small>
      </details>
      <details className="track-eq"><summary>Efectos de ambiente y color · pista {i+1}</summary>
        <label className="toggle-row"><input type="checkbox" aria-label={`Activar efectos pista ${i+1}`} disabled={busy||playing} checked={!!t.fx} onChange={e=>update(t.id,{fx:e.target.checked?{...DEFAULT_FX}:undefined})}/><span>Reverb, delay, saturación, chorus y protección de picos</span></label>
        {t.fx&&<><div className="editor-actions">
          {([{name:"Voz íntima",fx:{reverb:.12,roomMs:120,echo:.06,delayMs:150,feedback:.2,saturation:.04}},{name:"Ambiente amplio",fx:{reverb:.45,roomMs:440,echo:.12,delayMs:320,feedback:.35,saturation:0}},{name:"Eco urbano",fx:{reverb:.16,roomMs:200,echo:.35,delayMs:375,feedback:.45,saturation:.08}},{name:"Coros amplios",fx:{...DEFAULT_FX,reverb:.24,chorus:.6,chorusRate:.7,chorusDepth:4}},{name:"Control de picos",fx:{...DEFAULT_FX,reverb:0,limiter:.4}}]).map(p=><button key={p.name} className="ghost-button" disabled={busy||playing} onClick={()=>update(t.id,{fx:{...DEFAULT_FX,...p.fx}})}>{p.name}</button>)}</div>
          <div className="controls-grid">{([
            ["reverb","Reverb",0,1,.01,""],["roomMs","Tamaño de ambiente",50,500,10,"ms"],["echo","Mezcla delay",0,1,.01,""],["delayMs","Tiempo delay",40,800,5,"ms"],["feedback","Feedback",0,.75,.01,""],["saturation","Saturación",0,1,.01,""],["chorus","Chorus",0,1,.01,""],["chorusRate","Velocidad chorus",.1,4,.1,"Hz"],["chorusDepth","Profundidad chorus",1,8,.1,"ms"],["limiter","Protección de picos",0,1,.01,""],["wetDuck","Espacio vocal adaptativo",0,1,.01,""],["phraseEcho","Eco final de frase",0,1,.01,""],["wetTone","Filtrado de retornos FX",0,1,.01,""]
          ] as [keyof TrackFx,string,number,number,number,string][]).map(([key,label,min,max,step,unit])=><label key={key} className="control"><span><strong>{label}</strong><output>{unit?(t.fx![key]??DEFAULT_FX[key]??0)+" "+unit:Math.round((t.fx![key]??DEFAULT_FX[key]??0)*100)+"%"}</output></span><input type="range" aria-label={`${label} pista ${i+1}`} min={min} max={max} step={step} disabled={busy||playing} value={t.fx![key]??DEFAULT_FX[key]??0} onChange={e=>update(t.id,{fx:{...t.fx!,[key]:+e.target.value}})}/></label>)}</div></>}
        <small>Procesamiento local posterior a EQ y compresión, anterior a automatización y fader. El ambiente termina con el clip; al buscar una posición se reinicia su estado. El limitador controla picos de muestra antes del fader; no es true peak ni sustituye un limitador de master. No se incluye en stems pre-fader.</small>
      </details>
      <TrackAutomation index={i+1} points={t.automation} disabled={busy||playing} onChange={automation=>update(t.id,{automation})}/>
    </article>)}
    <label className="control"><span><strong>Master local</strong></span><select aria-label="Preset de masterización" disabled={busy} value={master} onChange={e=>{setMaster(e.target.value as MasterTarget);setDirty(true);setProjectDirty(true);}}><option value="off">Desactivado</option><option value="dynamic">Dinámico · objetivo -16 LUFS</option><option value="balanced">Equilibrado · objetivo -14 LUFS</option><option value="loud">Intenso · objetivo -11 LUFS</option></select><small>Compresión estéreo, limitación anticipativa moderada y ajuste de sonoridad con techo interpolado estimado de -1 dBTP (4×). El objetivo puede no alcanzarse sin saturar. No es un medidor certificado ni IA.</small></label>
    <div className="editor-actions"><button className="ghost-button" disabled={busy||!tracks.length} onClick={()=>void render(false)}>Preescuchar mezcla</button><button className="primary-button" disabled={busy||!tracks.length} onClick={()=>void render(true)}>{busy?"Procesando…":"Guardar mezcla WAV"}</button><button className="ghost-button" disabled={busy||!tracks.length} onClick={()=>void render(false,true)}>Descargar WAV final</button><button className="ghost-button" disabled={busy||playing||!tracks.length} onClick={()=>void downloadStemPack()}>Exportar todos los stems ZIP</button><button className="ghost-button" disabled={busy||playing||!tracks.length} onClick={()=>void downloadDelivery("instrumental")}>Descargar instrumental WAV</button><button className="ghost-button" disabled={busy||playing||!tracks.length} onClick={()=>void downloadDelivery("acapella")}>Descargar acapella WAV</button></div>
    {!autoReport&&preview&&url&&<div className="editor-preview"><audio controls src={url} preload="metadata"/><small>{dirty?"Mezcla anterior · vuelve a procesar":`Pico ${preview.stats.peakDb.toFixed(1)} dBFS · RMS ${preview.stats.rmsDb.toFixed(1)} dBFS · ajuste de pico ${preview.attenuationDb.toFixed(1)} dB`}</small></div>}
    {preview&&!dirty&&<ReferenceMatch mix={preview.blob} disabled={busy||playing} canTryEq={!!projectId&&!projectDirty&&!!preview.master&&master!=="off"&&preview.stats.duration<=EQ_MATCH_MAX_SECONDS} onTryEq={tryReferenceEq} onSaveEq={saveReferenceEq}/>}
    <details className="creative-assist" aria-label="Paquete de distribución"><summary>Distribution Ready PRO · paquete de entrega</summary><p className="quality-note">Usa la preescucha actualizada de la mezcla. Los datos de entrega son temporales y se restablecen al cargar o crear un proyecto. El ZIP contiene el WAV y un informe JSON con metadatos separados. No publica la canción ni certifica su aceptación.</p><div className="controls-grid"><label className="control"><span>Artista</span><input aria-label="Artista de entrega" maxLength={120} value={releaseArtist} disabled={busy} onChange={e=>setReleaseArtist(e.target.value)}/></label><label className="control"><span>Créditos (opcional)</span><input aria-label="Créditos de entrega" maxLength={500} value={releaseCredits} disabled={busy} onChange={e=>setReleaseCredits(e.target.value)}/></label><label className="control"><span>ISRC asignado (opcional)</span><input aria-label="ISRC de entrega" maxLength={20} value={releaseIsrc} disabled={busy} onChange={e=>setReleaseIsrc(e.target.value)}/></label><label className="toggle-row"><input type="checkbox" checked={releaseExplicit} disabled={busy} onChange={e=>setReleaseExplicit(e.target.checked)}/>Contenido explícito</label></div><button className="ghost-button" disabled={busy||playing||dirty||!preview||!releaseArtist.trim()} onClick={()=>void exportReleasePack()}>Exportar paquete de entrega ZIP</button>{deliveryReview&&deliveryReview.source===preview?.blob&&!dirty&&<div role="status"><p>WAV verificado · {deliveryReview.inspection.duration.toFixed(2)} s · pico {deliveryReview.inspection.peakDb.toFixed(1)} dBFS</p>{deliveryReview.inspection.warnings.length?deliveryReview.inspection.warnings.map((w,i)=><p className="quality-note" key={i}>{w}</p>):<p>Sin avisos en las comprobaciones realizadas. Escucha antes de publicar.</p>}</div>}</details>
    {preview?.master&&!dirty&&<section className="creative-assist master-review" aria-label="Revisión técnica de master"><p className="eyebrow">ZK / MASTER QUALITY · 音質</p><h3>Revisión técnica del master</h3><div className="master-review-grid"><div><small>Objetivo</small><strong>{preview.master.targetLufs} LUFS</strong></div><div><small>Resultado estimado</small><strong>{preview.master.outputLufs===null?"No medible":preview.master.outputLufs.toFixed(1)+" LUFS"}</strong></div><div><small>Pico estimado</small><strong>{preview.master.estimatedPeakDbtp.toFixed(1)} dBTP</strong></div><div><small>Limitador · reducción máx.</small><strong>{preview.master.limiterReductionDb.toFixed(1)} dB</strong></div></div>{preview.master.stereo&&<div className="master-review-grid"><div><small>Pérdida al convertir a mono</small><strong>{preview.master.stereo.monoLossDb===null?"No medible":preview.master.stereo.monoLossDb.toFixed(1)+" dB"}</strong></div><div><small>Graves · pérdida en mono</small><strong>{preview.master.stereo.lowMonoLossDb===null?"No medible":preview.master.stereo.lowMonoLossDb.toFixed(1)+" dB"}</strong></div><div><small>Ventanas activas con cancelación</small><strong>{preview.master.stereo.activeWindows?preview.master.stereo.badWindowPercent.toFixed(0)+"%":"No medible"}</strong></div></div>}<p>{reviewMaster(preview.master).message}</p><small>Medición aproximada. No certifica calidad artística ni reemplaza una escucha real.</small></section>}
    {preview?.master&&!dirty&&<p className="quality-note">Master: {preview.master.outputLufs===null?"sonoridad no medible":preview.master.outputLufs.toFixed(1)+" LUFS"} · pico estimado {preview.master.estimatedPeakDbtp.toFixed(1)} dBTP · ajuste {preview.master.gainDb.toFixed(1)} dB{preview.master.peakLimited?" · limitado por pico":""}</p>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
