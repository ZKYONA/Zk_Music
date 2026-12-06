/** Linear group buses. The same routing rules are used for live playback and export. */
export const GROUPS=["vocals","backing","drums","bass","instruments"] as const;
export type Group=typeof GROUPS[number];
export const GROUP_NAMES:Record<Group,string>={vocals:"Voces",backing:"Coros",drums:"Batería",bass:"Bajo",instruments:"Instrumentos"};
export interface GroupSettings{gainDb:number;mute:boolean}
export type GroupMixer=Partial<Record<Group,GroupSettings>>;
export function validGroups(v:unknown):v is GroupMixer{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 return Object.entries(v).every(([k,g])=>GROUPS.includes(k as Group)&&!!g&&typeof g==="object"&&Number.isFinite(g.gainDb)&&g.gainDb>=-24&&g.gainDb<=6&&typeof g.mute==="boolean");
}
export interface RoutedTrack{group?:Group;gainDb:number;mute:boolean;solo:boolean}
export function isMuted(t:RoutedTrack,groups:GroupMixer={}):boolean{return t.mute||!!(t.group&&groups[t.group]?.mute);}
export function audibleTracks<T extends RoutedTrack>(tracks:T[],groups:GroupMixer={}):T[]{
 const solo=tracks.some(t=>t.solo&&!isMuted(t,groups));return tracks.filter(t=>!isMuted(t,groups)&&(!solo||t.solo));
}
export function groupGainDb(t:RoutedTrack,groups:GroupMixer={}):number{return t.group?groups[t.group]?.gainDb??0:0;}
