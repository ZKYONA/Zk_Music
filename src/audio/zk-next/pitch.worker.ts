import { detectPitchYin } from "./pitch";
self.onmessage = (event: MessageEvent<{samples: Float32Array; sampleRate:number}>) => {
  const {samples,sampleRate}=event.data;
  self.postMessage(detectPitchYin(samples,sampleRate));
};
