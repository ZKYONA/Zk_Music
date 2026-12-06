import type { AmbienceSettings, VocalFxSettings } from "./audio/AudioEngine";
import type { VoiceCharacterMode } from "./audio/characters";
import type { VoiceEnhancementMode } from "./audio/enhancement";
import type { PerformanceProfile } from "./audio/performance";
import type { TuningSettings } from "./audio/tuning";

export interface StudioPreferences {
  profile: PerformanceProfile;
  fx: VocalFxSettings;
  enhancement: VoiceEnhancementMode;
  voiceCharacter: VoiceCharacterMode;
  ambience: AmbienceSettings;
  beatVolume: number;
  metronome: boolean;
  bpm: number;
  monitor: boolean;
  inputDeviceId: string;
  tuning: TuningSettings;
}

const STORAGE_KEY = "zk-music:studio-preferences:v1";

export function loadStudioPreferences(): Partial<StudioPreferences> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};

    return sanitizeStudioPreferences(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveStudioPreferences(preferences: StudioPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Storage can be unavailable in private/restricted browser modes.
  }
}

/** Treat localStorage as untrusted input; reject invalid settings independently. */
export function sanitizeStudioPreferences(input: unknown): Partial<StudioPreferences> {
  function object(value: unknown): Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string,unknown> : {};
  }
  const raw=object(input), out: Partial<StudioPreferences>={};
  function choice<T extends string>(value:unknown, allowed:readonly T[]):T|undefined {
    return typeof value==="string" && allowed.includes(value as T) ? value as T : undefined;
  }
  function num(value:unknown,min:number,max:number,fallback:number):number {
    return typeof value==="number" && Number.isFinite(value) ? Math.max(min,Math.min(max,value)) : fallback;
  }
  out.profile=choice(raw.profile,["low","medium","high","mobile"] as const);
  out.enhancement=choice(raw.enhancement,["raw","clean","flagship"] as const);
  out.voiceCharacter=choice(raw.voiceCharacter,["natural","warm","bright","radio","robot"] as const);
  const fx=object(raw.fx), ambience=object(raw.ambience), tuning=object(raw.tuning);
  out.fx={highPass:num(fx.highPass,40,180,80),low:num(fx.low,-8,8,0),mid:num(fx.mid,-8,8,1),high:num(fx.high,-8,8,1.5),compression:num(fx.compression,0,100,35),parallel:num(fx.parallel,0,100,0),output:num(fx.output,-12,3,-1)};
  out.ambience={reverb:num(ambience.reverb,0,60,12),delay:num(ambience.delay,0,50,7),delayMs:num(ambience.delayMs,60,650,145),feedback:num(ambience.feedback,0,65,18)};
  out.tuning={root:Math.round(num(tuning.root,0,11,0)),scale:choice(tuning.scale,["chromatic","major","minor","major-pentatonic","minor-pentatonic"] as const)??"chromatic"};
  out.beatVolume=num(raw.beatVolume,0,100,85);out.bpm=Math.round(num(raw.bpm,50,240,120));
  out.metronome=raw.metronome===true;
  // Explicit opt-in per session avoids unexpected acoustic feedback.
  out.monitor=false;
  if(typeof raw.inputDeviceId==="string" && raw.inputDeviceId.length<=1024) out.inputDeviceId=raw.inputDeviceId;
  return out;
}
