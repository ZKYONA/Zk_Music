export interface TrackFx {reverb:number;roomMs:number;echo:number;delayMs:number;feedback:number;saturation:number;chorus?:number;chorusRate?:number;chorusDepth?:number;limiter?:number;wetDuck?:number;phraseEcho?:number;wetTone?:number}
export const DEFAULT_FX:TrackFx;
export function fxEnabled(value:TrackFx|undefined):boolean;
export function validFx(value:unknown):value is TrackFx;
export interface FxState {f:TrackFx;lanes:unknown[]}
export function createFx(f:TrackFx,sr:number,count:number):FxState;
export function processFx(input:Float32Array[],output:Float32Array[],state:FxState):void;
export function applyTrackFx(channels:Float32Array[],sr:number,fx:TrackFx|undefined):void;
