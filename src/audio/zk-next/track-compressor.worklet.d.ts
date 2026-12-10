export interface TrackCompressor {threshold:number;ratio:number;attack:number;release:number;makeup:number}
export interface CompressorState {threshold:number;exponent:number;attack:number;release:number;makeup:number;gain:number}
export function validCompressor(value:unknown):value is TrackCompressor;
export function createCompressor(value:TrackCompressor,sr:number):CompressorState;
export function compressBlock(input:Float32Array[],output:Float32Array[],state:CompressorState):void;
