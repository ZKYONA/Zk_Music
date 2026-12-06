import {audibleTracks,type GroupMixer} from "./groupMixer.ts";
import {inferMixRole,type MixRole} from "./smartMix.ts";
import {FLAT_EQ} from "./trackEq.ts";
import type {StudioTrack,RenderedMix} from "./mixClient";
import type {MasterTarget} from "./mastering";
export const HIT_PROFILES=["balanced","club","natural"] as const;
export type HitProfile=typeof HIT_PROFILES[number];
export const HIT_DETAILS:Record<HitProfile,{name:string;description:string;master:Exclude<MasterTarget,"off">}>={
 balanced:{name:"Equilibrado",description:"Balance actual con master equilibrado.",master:"balanced"},
 club:{name:"Impacto urbano",description:"Bajo y batería protagonistas, voz presente y master intenso.",master:"loud"},
 natural:{name:"Natural",description:"Menos ambiente vocal y graves contenidos, master dinámico.",master:"dynamic"}
};
export interface HitVersion{profile:HitProfile;tracks:StudioTrack[];result:RenderedMix}
export const HIT_MAX_SECONDS=180;
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
export function hitRole(t:StudioTrack):MixRole{
 if(t.group==="vocals")return "voice";if(t.group==="backing")return "backing";if(t.group==="drums")return "drums";if(t.group==="bass")return "bass";if(t.group==="instruments")return "music";return inferMixRole(t.name);
}
export function planHitVersion(tracks:StudioTrack[],profile:HitProfile,groups:GroupMixer={}):StudioTrack[]{
 if(!HIT_PROFILES.includes(profile))throw Error("Versión inválida.");
 const active=new Set(audibleTracks(tracks,groups).map(t=>t.id));
 if(!active.size)throw Error("No hay pistas audibles para comparar.");
 return tracks.map(t=>{
  if(!active.has(t.id)||profile==="balanced")return t;
  const role=hitRole(t),eq={...(t.eq??FLAT_EQ)},patch:Partial<StudioTrack>={};
  let gain=0;
  if(profile==="club"){
   if(role==="voice"){gain=.5;eq.high=clamp(eq.high+.75,-12,12);}
   else if(role==="bass"){gain=1.5;eq.low=clamp(eq.low+.75,-12,12);}
   else if(role==="drums"){gain=1;eq.high=clamp(eq.high+.5,-12,12);}
   else if(role==="music"){gain=-.75;eq.low=clamp(eq.low-.5,-12,12);}
   else if(role==="backing")gain=-.5;
  }else{
   if(role==="voice"){gain=.75;eq.high=clamp(eq.high-.5,-12,12);if(t.fx)patch.fx={...t.fx,reverb:t.fx.reverb*.65,echo:t.fx.echo*.5};}
   else if(role==="bass"){gain=-1.5;eq.low=clamp(eq.low-1,-12,12);}
   else if(role==="drums")gain=-1;
   else if(role==="music")gain=-.5;
   else if(role==="backing"){gain=-.5;if(t.fx)patch.fx={...t.fx,reverb:t.fx.reverb*.8,echo:t.fx.echo*.7};}
  }
  if(!gain&&!patch.fx&&eq.low===(t.eq??FLAT_EQ).low&&eq.mid===(t.eq??FLAT_EQ).mid&&eq.high===(t.eq??FLAT_EQ).high)return t;
  return {...t,...patch,gainDb:clamp(t.gainDb+gain,-36,12),eq};
 });
}
/** Equal-loudness audition attenuates louder renders; export is untouched. */
export function matchedAuditionVolume(level:number|null,reference:number|null):number{
 return level===null||reference===null||!Number.isFinite(level)||!Number.isFinite(reference)?1:clamp(10**((reference-level)/20),0,1);
}
