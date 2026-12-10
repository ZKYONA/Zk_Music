import type { PitchReading } from "../AudioEngine";
import {findNearestScaleTarget,type TuningSettings} from "../tuning";
export interface CorrectionSettings {enabled:boolean;amount:number;speedMs:number;humanize:number}
export const DEFAULT_CORRECTION:CorrectionSettings={enabled:false,amount:80,speedMs:65,humanize:15};
export function correctionRatio(reading:PitchReading|null,tuning:TuningSettings,settings:CorrectionSettings):number{
  if(!settings.enabled||!reading||reading.confidence<.75||!Number.isFinite(reading.frequency)||reading.frequency<=0)return 1;
  const target=findNearestScaleTarget(reading,tuning);
  if(!target)return 1;
  const cents=1200*Math.log2(target.frequency/reading.frequency);
  const deadband=Math.max(0,Math.min(30,settings.humanize));
  const adjusted=Math.sign(cents)*Math.max(0,Math.abs(cents)-deadband);
  const amount=Math.max(0,Math.min(100,settings.amount))/100;
  return 2**(Math.max(-200,Math.min(200,adjusted*amount))/1200);
}
