import {isMuted,type RoutedTrack,type GroupMixer} from "./groupMixer.ts";
export type DeliveryVersion="instrumental"|"acapella";
/** Keep all timeline tracks so the renderer retains the full arrangement
 * duration. Explicit group assignments only; respect mute, ignore solo.
 * No mutation of project settings or source files. */
export function planDeliveryVersion<T extends RoutedTrack>(tracks:readonly T[],groups:GroupMixer,version:DeliveryVersion):{tracks:T[];included:number;unassigned:number}{
 if(!["instrumental","acapella"].includes(version))throw Error("Versión de entrega inválida.");
 let included=0,unassigned=0;
 const next=tracks.map(t=>{
  const assigned=t.group!==undefined;if(!assigned&&!isMuted(t,groups))unassigned++;
  const wanted=version==="acapella"?t.group==="vocals"||t.group==="backing":t.group==="drums"||t.group==="bass"||t.group==="instruments";
  const mute=!wanted||isMuted(t,groups);if(!mute)included++;
  return {...t,mute,solo:false};
 });
 return {tracks:next,included,unassigned};
}
