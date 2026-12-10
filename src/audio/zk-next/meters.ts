export const METER_FLOOR=-90;
/** Sample peak, not true peak or loudness. Ignore non-finite samples. */
export function samplePeakDb(channels:readonly Float32Array[]):number{
 let peak=0;for(const c of channels)for(const x of c)if(Number.isFinite(x))peak=Math.max(peak,Math.abs(x));
 return Math.max(METER_FLOOR,20*Math.log10(Math.max(peak,10**(METER_FLOOR/20))));
}
export function meterFraction(db:number):number{return Number.isFinite(db)?Math.max(0,Math.min(1,(db+60)/60)):0;}
