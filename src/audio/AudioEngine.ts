import type {TakeQuality} from "./zk-next/takeQuality";
import {inputSnapshot,type InputSnapshot} from "./zk-next/micCheck";
import {splitDualCapture} from "./zk-next/dualCapture";
import parallelUrl from "./zk-next/parallel-vocal.worklet.js?url&no-inline";
import deesserUrl from "./zk-next/deesser.worklet.js?url&no-inline";
import { correctionRatio, DEFAULT_CORRECTION, type CorrectionSettings } from "./zk-next/correction";
import { DEFAULT_TUNING, type TuningSettings } from "./tuning";
import pitchShiftUrl from "./zk-next/pitch-shift.worklet.js?url&no-inline";
import { detectPitchYin, type PitchReading } from "./zk-next/pitch";
import { recordPcm, type Capture } from "./zk-next/recorder";
import { exportCapture } from "./zk-next/captureExport";
import {
  PERFORMANCE_PROFILES,
  type PerformanceProfile,
} from "./performance";
import {
  VOICE_ENHANCEMENT_PROFILES,
  type VoiceEnhancementMode,
} from "./enhancement";
import {
  VOICE_CHARACTER_PROFILES,
  type VoiceCharacterMode,
} from "./characters";

export interface VocalFxSettings {
  highPass: number;
  low: number;
  mid: number;
  high: number;
  compression: number;
  parallel?: number;
  output: number;
}

export interface AmbienceSettings {
  reverb: number;
  delay: number;
  delayMs: number;
  feedback: number;
}

export type CaptureMode = "mix" | "vocal" | "dry" | "dual";

export interface TakeAnalysis {
  duration: number;
  peaks: number[];
  quality?:TakeQuality;
}

export interface InputMetrics {
  level: number;
  peak: number;
  clipping: boolean;
}

export type { PitchReading } from "./zk-next/pitch";

const DEFAULT_FX: VocalFxSettings = {
  highPass: 80,
  low: 0,
  mid: 1,
  high: 1.5,
  compression: 35,
  parallel: 0,
  output: -1,
};

const DEFAULT_AMBIENCE: AmbienceSettings = {
  reverb: 12,
  delay: 7,
  delayMs: 145,
  feedback: 18,
};

function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

function createDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 2048;
  const curve = new Float32Array(
    new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT),
  );
  const drive = Math.max(0, amount) * 0.6;

  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = drive === 0 ? x : ((1 + drive) * x) / (1 + drive * Math.abs(x));
  }

  return curve;
}

function createReverbImpulse(context: AudioContext, seconds = 1.5): AudioBuffer {
  const length = Math.max(1, Math.floor(context.sampleRate * seconds));
  const impulse = context.createBuffer(2, length, context.sampleRate);

  for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
    const data = impulse.getChannelData(channel);
    let seed = 17 + channel * 101;

    for (let i = 0; i < length; i += 1) {
      seed = (seed * 16807) % 2147483647;
      const noise = (seed / 2147483647) * 2 - 1;
      const decay = Math.pow(1 - i / length, 2.6);
      data[i] = noise * decay;
    }
  }

  return impulse;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let index = 0; index < text.length; index += 1) {
    view.setUint8(offset + index, text.charCodeAt(index));
  }
}

function audioBufferToWav(buffer: AudioBuffer): Blob {
  const channels = Math.max(1, Math.min(2, buffer.numberOfChannels));
  const bytesPerSample = 2;
  const frameCount = buffer.length;
  const dataSize = frameCount * channels * bytesPerSample;
  const bytes = new ArrayBuffer(44 + dataSize);
  const view = new DataView(bytes);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, bytesPerSample * 8, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);

  const channelData = Array.from(
    { length: channels },
    (_, channel) => buffer.getChannelData(channel),
  );

  let offset = 44;
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channelData[channel][frame] ?? 0));
      const pcm = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, Math.round(pcm), true);
      offset += bytesPerSample;
    }
  }

  return new Blob([bytes], { type: "audio/wav" });
}


export class AudioEngine {
  private profile: PerformanceProfile;
  private enhancementMode: VoiceEnhancementMode = "flagship";
  private voiceCharacter: VoiceCharacterMode = "natural";
  private ambience: AmbienceSettings = { ...DEFAULT_AMBIENCE };
  private context: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private noiseGate: AudioWorkletNode | null = null;
  private highPass: BiquadFilterNode | null = null;
  private lowEq: BiquadFilterNode | null = null;
  private midEq: BiquadFilterNode | null = null;
  private clarityEq: BiquadFilterNode | null = null;
  private deEssEq: BiquadFilterNode | null = null;
  private dynamicDeesser: AudioWorkletNode | null = null;
  private highEq: BiquadFilterNode | null = null;
  private airEq: BiquadFilterNode | null = null;
  private characterHighPass: BiquadFilterNode | null = null;
  private characterLowPass: BiquadFilterNode | null = null;
  private characterWarmth: BiquadFilterNode | null = null;
  private characterPresence: BiquadFilterNode | null = null;
  private characterDistortion: WaveShaperNode | null = null;
  private ringGain: GainNode | null = null;
  private ringOscillator: OscillatorNode | null = null;
  private ringDepth: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private parallelVocal: AudioWorkletNode | null = null;
  private dryGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private reverbWet: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayWet: GainNode | null = null;
  private delayFeedback: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private master: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private pitchAnalyser: AnalyserNode | null = null;
  private pitchWorker: Worker | null = null;
  private pitchShift: AudioWorkletNode | null = null;
  private correction: CorrectionSettings = {...DEFAULT_CORRECTION};
  private tuning: TuningSettings = {...DEFAULT_TUNING};
  private pitchWorkerUnavailable = false;
  private pitchPending = false;
  private cachedPitch: PitchReading | null = null;
  private pitchSink: GainNode | null = null;
  private mixBus: GainNode | null = null;
  private beatBuffer: AudioBuffer | null = null;
  private beatSource: AudioBufferSourceNode | null = null;
  private beatGain: GainNode | null = null;
  private capture: Capture | null = null;
  private startingTake = false;
  private contextTask: Promise<AudioContext> | null = null;
  private micTask: Promise<void> | null = null;
  private monitorEnabled = false;
  private preferredInputDeviceId = "";
  private beatLevel = 0.85;
  private metronomeEnabled = false;
  private metronomeBpm = 120;
  private metronomeTimer: number | null = null;
  private metronomeBeat = 0;
  private calibratedGateThresholdDb: number | null = null;
  private fx: VocalFxSettings = { ...DEFAULT_FX };

  constructor(profile: PerformanceProfile) {
    this.profile = profile;
  }

  setCorrection(settings:CorrectionSettings,tuning:TuningSettings):void {
    this.correction={...settings};this.tuning={...tuning};
    this.sendCorrection(this.cachedPitch);
  }
  correctionAvailable():boolean { return !!this.pitchShift; }
  private sendCorrection(reading:PitchReading|null):void {
    this.pitchShift?.port.postMessage({type:"target",enabled:this.correction.enabled&&this.correction.amount>0,
      ratio:correctionRatio(reading,this.tuning,this.correction),frequency:reading&&reading.confidence>=.75?reading.frequency:0,
      speedMs:this.correction.speedMs});
  }

  setProfile(profile: PerformanceProfile): void {
    this.profile = profile;
    if (this.analyser) {
      this.analyser.fftSize = PERFORMANCE_PROFILES[profile].analyserFftSize;
      if (this.inputAnalyser) this.inputAnalyser.fftSize = this.analyser.fftSize;
    }
  }

  getEnhancementMode(): VoiceEnhancementMode {
    return this.enhancementMode;
  }

  getVoiceCharacter(): VoiceCharacterMode {
    return this.voiceCharacter;
  }

  setVoiceCharacter(mode: VoiceCharacterMode): void {
    this.voiceCharacter = mode;
    this.applyVoiceCharacter();
  }

  setAmbience(next: AmbienceSettings): void {
    this.ambience = { ...next };
    this.applyAmbience();
  }

  async setEnhancementMode(mode: VoiceEnhancementMode): Promise<void> {
    if (mode === this.enhancementMode) return;

    if (this.capture || this.startingTake) throw new Error("Detén la grabación antes de cambiar la mejora.");
    if (this.micStream || this.micTask) await this.replaceMicrophone(this.preferredInputDeviceId, mode);
    this.enhancementMode = mode;
    this.calibratedGateThresholdDb = null;
    this.applyEnhancement();
    this.applyFx(this.fx);
  }

  private async ensureContext(): Promise<AudioContext> {
    if (this.contextTask) return this.contextTask;
    const task = this.initializeContext();
    this.contextTask = task;
    try { return await task; } finally { if (this.contextTask === task) this.contextTask = null; }
  }

  private async initializeContext(): Promise<AudioContext> {
    if (!this.context) {
      const config = PERFORMANCE_PROFILES[this.profile];
      try{this.context = new AudioContext({latencyHint: config.latencyHint,sampleRate: config.sampleRate});}
      catch(error){if(!(error instanceof DOMException)||!['NotSupportedError','NotAllowedError'].includes(error.name))throw error;this.context=new AudioContext({latencyHint:config.latencyHint});}

      this.highPass = this.context.createBiquadFilter();
      this.highPass.type = "highpass";

      this.lowEq = this.context.createBiquadFilter();
      this.lowEq.type = "lowshelf";
      this.lowEq.frequency.value = 140;

      this.midEq = this.context.createBiquadFilter();
      this.midEq.type = "peaking";
      this.midEq.frequency.value = 2200;
      this.midEq.Q.value = 0.9;

      this.clarityEq = this.context.createBiquadFilter();
      this.clarityEq.type = "peaking";
      this.clarityEq.frequency.value = 3800;
      this.clarityEq.Q.value = 0.75;

      this.deEssEq = this.context.createBiquadFilter();
      this.deEssEq.type = "peaking";
      this.deEssEq.frequency.value = 6500;
      this.deEssEq.Q.value = 1.2;

      this.highEq = this.context.createBiquadFilter();
      this.highEq.type = "highshelf";
      this.highEq.frequency.value = 7800;

      this.airEq = this.context.createBiquadFilter();
      this.airEq.type = "highshelf";
      this.airEq.frequency.value = 10500;

      this.characterHighPass = this.context.createBiquadFilter();
      this.characterHighPass.type = "highpass";

      this.characterLowPass = this.context.createBiquadFilter();
      this.characterLowPass.type = "lowpass";

      this.characterWarmth = this.context.createBiquadFilter();
      this.characterWarmth.type = "lowshelf";
      this.characterWarmth.frequency.value = 220;

      this.characterPresence = this.context.createBiquadFilter();
      this.characterPresence.type = "peaking";
      this.characterPresence.frequency.value = 3200;
      this.characterPresence.Q.value = 0.9;

      this.characterDistortion = this.context.createWaveShaper();
      this.characterDistortion.oversample = "2x";

      this.ringGain = this.context.createGain();
      this.ringGain.gain.value = 1;
      this.ringOscillator = this.context.createOscillator();
      this.ringOscillator.type = "sine";
      this.ringDepth = this.context.createGain();
      this.ringDepth.gain.value = 0;
      this.ringOscillator.connect(this.ringDepth);
      this.ringDepth.connect(this.ringGain.gain);
      this.ringOscillator.start();

      this.compressor = this.context.createDynamicsCompressor();
      this.dryGain = this.context.createGain();
      this.convolver = this.context.createConvolver();
      this.reverbWet = this.context.createGain();
      this.delayNode = this.context.createDelay(1.5);
      this.delayWet = this.context.createGain();
      this.delayFeedback = this.context.createGain();
      this.limiter = this.context.createDynamicsCompressor();
      this.master = this.context.createGain();

      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = config.analyserFftSize;
      this.analyser.smoothingTimeConstant = 0.78;

      this.pitchAnalyser = this.context.createAnalyser();
      this.pitchAnalyser.fftSize = 2048;
      this.pitchAnalyser.smoothingTimeConstant = 0;
      this.pitchSink = this.context.createGain();
      this.pitchSink.gain.value = 0;
      this.pitchAnalyser.connect(this.pitchSink).connect(this.context.destination);
      this.inputAnalyser = this.context.createAnalyser();
      this.inputAnalyser.fftSize = config.analyserFftSize;
      this.inputAnalyser.connect(this.pitchSink);

      this.mixBus = this.context.createGain();
      this.beatGain = this.context.createGain();
      this.beatGain.gain.value = this.beatLevel;

      try {
        await this.context.audioWorklet.addModule(`${import.meta.env.BASE_URL}worklets/noise-gate.js`);
        this.noiseGate = new AudioWorkletNode(this.context, "zk-noise-gate");
        this.noiseGate.connect(this.highPass!);
        this.noiseGate.connect(this.pitchAnalyser!);
      } catch {
        this.noiseGate = null;
      }

      try {
        await this.context.audioWorklet.addModule(pitchShiftUrl);
        this.pitchShift=new AudioWorkletNode(this.context,"zk-pitch-shift-v1",{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:"explicit"});
      } catch { this.pitchShift=null; }
      if(this.pitchShift){
        this.highPass.connect(this.pitchShift).connect(this.lowEq);
        this.sendCorrection(null);
      } else this.highPass.connect(this.lowEq);

      try {
        await this.context.audioWorklet.addModule(deesserUrl);
        this.dynamicDeesser=new AudioWorkletNode(this.context,"zk-deesser-v1",{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:"explicit"});
      } catch {this.dynamicDeesser=null;}
      this.lowEq.connect(this.midEq).connect(this.clarityEq).connect(this.deEssEq);
      if(this.dynamicDeesser)this.deEssEq.connect(this.dynamicDeesser).connect(this.highEq);
      else this.deEssEq.connect(this.highEq);
      this.highEq
        .connect(this.airEq)
        .connect(this.characterHighPass)
        .connect(this.characterLowPass)
        .connect(this.characterWarmth)
        .connect(this.characterPresence)
        .connect(this.characterDistortion)
        .connect(this.ringGain)
        .connect(this.compressor);

      try {
        await this.context.audioWorklet.addModule(parallelUrl);
        this.parallelVocal=new AudioWorkletNode(this.context,"zk-parallel-vocal",{numberOfInputs:1,numberOfOutputs:1,channelCount:1,channelCountMode:"explicit",outputChannelCount:[1]});
      } catch {this.parallelVocal=null;}
      const vocalBus:AudioNode=this.parallelVocal??this.compressor;
      if(this.parallelVocal)this.compressor.connect(this.parallelVocal);
      vocalBus.connect(this.dryGain).connect(this.limiter);
      vocalBus.connect(this.convolver).connect(this.reverbWet).connect(this.limiter);
      vocalBus.connect(this.delayNode).connect(this.delayWet).connect(this.limiter);
      this.delayNode.connect(this.delayFeedback).connect(this.delayNode);

      this.limiter
        .connect(this.master)
        .connect(this.analyser)
        .connect(this.mixBus);

      this.limiter.threshold.value = -1.2;
      this.limiter.knee.value = 0;
      this.limiter.ratio.value = 20;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.06;

      const reverbSeconds = this.profile === "mobile" || this.profile === "low" ? 1.1 : 1.6;
      this.convolver.buffer = createReverbImpulse(this.context, reverbSeconds);

      this.applyEnhancement();
      this.applyFx(this.fx);
      this.applyVoiceCharacter();
      this.applyAmbience();

      if (this.monitorEnabled) {
        this.master.connect(this.context.destination);
      }
    }

    if (this.context.state === "suspended") {
      await this.context.resume();
    }

    return this.context;
  }

  async enableMicrophone(): Promise<void> {
    if (this.micTask) await this.micTask;
    if (this.micStream?.getAudioTracks().some(track => track.readyState === "live")) return;
    await this.replaceMicrophone(this.preferredInputDeviceId, this.enhancementMode);
  }

  private async replaceMicrophone(deviceId: string, mode: VoiceEnhancementMode): Promise<void> {
    if (this.micTask) throw new Error("Hay un cambio de micrófono en curso.");
    const task = this.openMicrophone(deviceId, mode);
    this.micTask = task;
    try { await task; } finally { if (this.micTask === task) this.micTask = null; }
  }

  private async openMicrophone(deviceId: string, mode: VoiceEnhancementMode): Promise<void> {
    const context = await this.ensureContext();
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("El micrófono requiere HTTPS o localhost.");
    const config = PERFORMANCE_PROFILES[this.profile];
    const enhancement = VOICE_ENHANCEMENT_PROFILES[mode];
    const stream = await navigator.mediaDevices.getUserMedia({ audio: {
      channelCount: 1, sampleRate: config.sampleRate,
      echoCancellation: enhancement.browserEchoCancellation,
      noiseSuppression: enhancement.browserNoiseSuppression,
      autoGainControl: enhancement.browserAutoGain,
      deviceId: deviceId ? { exact: deviceId } : undefined,
    }});
    let source: MediaStreamAudioSourceNode | undefined;
    try {
      if (this.context !== context || context.state === "closed") throw new Error("El motor se cerró.");
      source = context.createMediaStreamSource(stream);
      source.connect(this.inputAnalyser!);
      if (this.noiseGate) source.connect(this.noiseGate);
      else { source.connect(this.highPass!); source.connect(this.pitchAnalyser!); }
    } catch (error) {
      source?.disconnect();
      stream.getTracks().forEach(track => track.stop());
      throw error;
    }
    this.disconnectMicrophone();
    this.micStream = stream;
    this.micSource = source;
    for (const track of stream.getAudioTracks()) track.addEventListener("ended", () => {
      if (this.micStream === stream && this.capture) {
        // Finalize the audio already captured if the device is removed.
        void this.capture.stop("El micrófono se desconectó durante la grabación.").catch(() => {});
      }
    }, { once: true });
  }

  disableMicrophone():void {
    if(this.capture||this.startingTake||this.micTask)throw new Error("Detén la operación actual antes de desconectar el micrófono.");
    this.setMonitor(false);this.disconnectMicrophone();this.cachedPitch=null;this.sendCorrection(null);
  }

  hasLiveMicrophone(): boolean { return this.micStream?.getAudioTracks().some(track => track.readyState === "live") ?? false; }

  async listInputDevices(): Promise<MediaDeviceInfo[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((device) => device.kind === "audioinput");
  }

  async setInputDevice(deviceId: string): Promise<void> {
    if (deviceId === this.preferredInputDeviceId) return;
    if (this.capture || this.startingTake) throw new Error("Detén la grabación antes de cambiar la entrada.");
    if (this.micStream || this.micTask) await this.replaceMicrophone(deviceId, this.enhancementMode);
    this.preferredInputDeviceId = deviceId;
  }

  setBeatVolume(value: number): void {
    this.beatLevel = Math.max(0, Math.min(1, value));
    if (this.beatGain && this.context) {
      this.beatGain.gain.setTargetAtTime(this.beatLevel, this.context.currentTime, 0.015);
    } else if (this.beatGain) {
      this.beatGain.gain.value = this.beatLevel;
    }
  }

  setMetronome(enabled: boolean, bpm = this.metronomeBpm): void {
    this.metronomeEnabled = enabled;
    this.metronomeBpm = Math.max(50, Math.min(240, bpm));

    if (this.capture !== null) {
      if (enabled) this.startMetronome();
      else this.stopMetronome();
    }
  }

  setMetronomeBpm(bpm: number): void {
    this.metronomeBpm = Math.max(50, Math.min(240, bpm));
    if (this.metronomeEnabled && this.capture !== null) {
      this.startMetronome();
    }
  }

  private playMetronomeTick(accent: boolean): void {
    if (!this.context) return;

    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();

    oscillator.type = "sine";
    oscillator.frequency.value = accent ? 1320 : 880;
    gain.gain.setValueAtTime(accent ? 0.16 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    oscillator.connect(gain).connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.055);
  }

  private startMetronome(): void {
    this.stopMetronome();
    if (!this.metronomeEnabled || !this.context) return;

    const intervalMs = 60000 / this.metronomeBpm;
    this.metronomeBeat = 0;

    const tick = () => {
      this.playMetronomeTick(this.metronomeBeat % 4 === 0);
      this.metronomeBeat = (this.metronomeBeat + 1) % 4;
    };

    tick();
    this.metronomeTimer = window.setInterval(tick, intervalMs);
  }

  private stopMetronome(): void {
    if (this.metronomeTimer !== null) {
      window.clearInterval(this.metronomeTimer);
      this.metronomeTimer = null;
    }
    this.metronomeBeat = 0;
  }

  private disconnectMicrophone(): void {
    try {
      this.micSource?.disconnect();
      // Gate downstream connections are retained until the context closes.
    } catch {
      // Node may already be disconnected.
    }

    this.micStream?.getTracks().forEach((track) => track.stop());
    this.micStream = null;
    this.micSource = null;
  }

  private applyVoiceCharacter(): void {
    if (!this.context) return;

    const profile = VOICE_CHARACTER_PROFILES[this.voiceCharacter];
    const now = this.context.currentTime;

    this.characterHighPass?.frequency.setTargetAtTime(profile.highPassHz, now, 0.015);
    this.characterLowPass?.frequency.setTargetAtTime(profile.lowPassHz, now, 0.015);
    this.characterWarmth?.gain.setTargetAtTime(profile.warmthDb, now, 0.015);
    this.characterPresence?.gain.setTargetAtTime(profile.presenceDb, now, 0.015);

    if (this.characterDistortion) {
      this.characterDistortion.curve = createDistortionCurve(profile.distortion);
    }

    if (this.ringOscillator && this.ringDepth && this.ringGain) {
      this.ringOscillator.frequency.setTargetAtTime(
        Math.max(1, profile.ringModHz || 1),
        now,
        0.02,
      );
      this.ringDepth.gain.setTargetAtTime(profile.ringModDepth, now, 0.02);
      this.ringGain.gain.setTargetAtTime(
        profile.ringModDepth > 0 ? 1 - profile.ringModDepth : 1,
        now,
        0.02,
      );
    }
  }

  private applyAmbience(): void {
    if (!this.context) return;

    const now = this.context.currentTime;
    const reverb = Math.max(0, Math.min(100, this.ambience.reverb));
    const delay = Math.max(0, Math.min(100, this.ambience.delay));
    const delayMs = Math.max(40, Math.min(1000, this.ambience.delayMs));
    const feedback = Math.max(0, Math.min(70, this.ambience.feedback));

    this.dryGain?.gain.setTargetAtTime(1, now, 0.02);
    this.reverbWet?.gain.setTargetAtTime((reverb / 100) * 0.75, now, 0.02);
    this.delayWet?.gain.setTargetAtTime((delay / 100) * 0.7, now, 0.02);
    this.delayNode?.delayTime.setTargetAtTime(delayMs / 1000, now, 0.02);
    this.delayFeedback?.gain.setTargetAtTime(feedback / 100, now, 0.02);
  }

  private applyEnhancement(): void {
    const enhancement = VOICE_ENHANCEMENT_PROFILES[this.enhancementMode];
    if (!this.context) return;

    const now = this.context.currentTime;
    this.clarityEq?.gain.setTargetAtTime(enhancement.clarityDb, now, 0.015);
    this.deEssEq?.gain.setTargetAtTime(this.dynamicDeesser?0:enhancement.deEssDb, now, 0.015);
    this.dynamicDeesser?.parameters.get("amount")?.setTargetAtTime(this.enhancementMode==="raw"?0:this.enhancementMode==="clean"?6:9,now,.015);
    this.airEq?.gain.setTargetAtTime(enhancement.airDb, now, 0.015);

    if (this.noiseGate) {
      const gateThreshold =
        this.calibratedGateThresholdDb ?? enhancement.gateThresholdDb;
      this.noiseGate.parameters.get("thresholdDb")?.setValueAtTime(gateThreshold, now);
      this.noiseGate.parameters.get("floorDb")?.setValueAtTime(enhancement.gateFloorDb, now);
      this.noiseGate.parameters.get("attackMs")?.setValueAtTime(8, now);
      this.noiseGate.parameters.get("releaseMs")?.setValueAtTime(150, now);
    }

    this.applyFx(this.fx);
  }

  /** Diagnostic only: measure the input tap without changing gate or gain. */
  async measureMicStage():Promise<{samples:InputSnapshot[];stream:MediaStream}>{
    if(this.capture||this.startingTake)throw Error("Detén la grabación antes de medir la entrada.");
    await this.enableMicrophone();
    const stream=this.micStream,analyser=this.inputAnalyser,context=this.context;
    if(!stream||!analyser||!context||context.state!=="running")throw Error("Entrada de audio no disponible.");
    const samples:InputSnapshot[]=[],values=new Float32Array(analyser.fftSize);
    for(let i=0;i<24;i++){
      if(this.micStream!==stream||this.context!==context||context.state!=="running"||!this.hasLiveMicrophone()||this.capture||this.startingTake||analyser.fftSize!==values.length)throw Error("La entrada cambió durante la medición. Repite la prueba.");
      analyser.getFloatTimeDomainData(values);samples.push(inputSnapshot(values));
      await new Promise<void>(resolve=>setTimeout(resolve,65));
    }
    if(this.micStream!==stream||!this.hasLiveMicrophone())throw Error("El micrófono se desconectó.");
    return {samples,stream};
  }

  async calibrateRoom(durationMs = 1200): Promise<number> {
    await this.enableMicrophone();

    if (!this.inputAnalyser || !this.context) {
      throw new Error("No se pudo iniciar la calibración de ambiente.");
    }

    const startedAt = performance.now();
    const readings: number[] = [];

    while (performance.now() - startedAt < durationMs) {
      const values = new Float32Array(this.inputAnalyser.fftSize);
      this.inputAnalyser.getFloatTimeDomainData(values);

      let sum = 0;
      for (const value of values) {
        sum += value * value;
      }

      const rms = Math.sqrt(sum / values.length);
      const db = 20 * Math.log10(Math.max(rms, 0.000001));
      readings.push(db);

      await new Promise((resolve) => setTimeout(resolve, 60));
    }

    if (readings.length === 0) {
      throw new Error("No se pudo medir el ruido ambiente.");
    }

    readings.sort((a, b) => a - b);
    const percentileIndex = Math.min(
      readings.length - 1,
      Math.floor(readings.length * 0.75),
    );
    const noiseFloorDb = readings[percentileIndex];
    const thresholdDb = Math.max(-60, Math.min(-28, noiseFloorDb + 8));

    this.calibratedGateThresholdDb = thresholdDb;

    if (this.noiseGate) {
      this.noiseGate.parameters
        .get("thresholdDb")
        ?.setValueAtTime(thresholdDb, this.context.currentTime);
    }

    return thresholdDb;
  }

  applyFx(next: VocalFxSettings): void {
    this.fx = { ...next };
    if (!this.context) return;

    const enhancement = VOICE_ENHANCEMENT_PROFILES[this.enhancementMode];
    const now = this.context.currentTime;

    this.highPass?.frequency.setTargetAtTime(next.highPass, now, 0.01);
    this.lowEq?.gain.setTargetAtTime(next.low, now, 0.01);
    this.midEq?.gain.setTargetAtTime(next.mid, now, 0.01);
    this.highEq?.gain.setTargetAtTime(next.high, now, 0.01);

    if (this.compressor) {
      const amount = Math.max(
        0,
        Math.min(100, next.compression + enhancement.compressorBoost),
      );
      this.compressor.threshold.setTargetAtTime(-10 - amount * 0.25, now, 0.01);
      this.compressor.ratio.setTargetAtTime(1 + amount * 0.05, now, 0.01);
      this.compressor.knee.setTargetAtTime(12, now, 0.01);
      this.compressor.attack.setTargetAtTime(0.008, now, 0.01);
      this.compressor.release.setTargetAtTime(0.18, now, 0.01);
    }

    this.parallelVocal?.port.postMessage({amount:next.parallel??0});
    this.master?.gain.setTargetAtTime(
      dbToGain(next.output + enhancement.outputDb),
      now,
      0.01,
    );
  }

  setMonitor(enabled: boolean): void {
    if (enabled === this.monitorEnabled) return;
    this.monitorEnabled = enabled;

    if (!this.master || !this.context) return;

    if (enabled) {
      this.master.connect(this.context.destination);
    } else {
      try {
        this.master.disconnect(this.context.destination);
      } catch {
        // Already disconnected.
      }
    }
  }

  async loadBeat(file: File): Promise<void> {
    const context = await this.ensureContext();
    if (this.capture || this.startingTake) throw new Error("Detén la grabación antes de importar.");
    if (file.size > 64 * 1024 * 1024) throw new Error("El beat supera los 64 MB.");
    const bytes = await file.arrayBuffer();
    const decoded = await context.decodeAudioData(bytes);
    if (decoded.length * decoded.numberOfChannels * 4 > 128 * 1024 * 1024) throw new Error("El beat decodificado supera los 128 MiB.");
    this.stopBeat();
    this.beatBuffer = decoded;
  }

  hasBeat(): boolean {
    return this.beatBuffer !== null;
  }

  async playBeat(): Promise<void> {
    const context = await this.ensureContext();
    if (!this.beatBuffer) throw new Error("Primero importa un beat.");

    this.stopBeat();

    const source = context.createBufferSource();
    source.buffer = this.beatBuffer;
    source.connect(this.beatGain!);
    this.beatGain!.connect(context.destination);
    this.beatGain!.connect(this.mixBus!);
    source.start();

    source.onended = () => {
      if (this.beatSource === source) {
        this.beatSource = null;
      }
    };

    this.beatSource = source;
  }

  stopBeat(): void {
    if (this.beatSource) {
      try {
        this.beatSource.stop();
      } catch {
        // Source may already be stopped.
      }
      this.beatSource.disconnect();
      this.beatSource = null;
    }

    if (this.beatGain) {
      try {
        this.beatGain.disconnect();
      } catch {
        // Already disconnected.
      }
    }
  }

  async startTake(playBeat = true, mode: CaptureMode = "mix"): Promise<{ result: Promise<{blob: Blob; analysis: TakeAnalysis; interrupted?:string;dryBackup?:{blob:Blob;analysis:TakeAnalysis}}> }> {
    if (this.capture || this.startingTake) throw new Error("Ya hay una grabación activa.");
    this.startingTake = true;
    let capture: Capture | undefined;
    try {
      await this.enableMicrophone();
      const context = this.context!;
      this.stopBeat();
      const tap = mode === "dry" || mode === "dual" ? this.micSource! : mode === "vocal" ? this.master! : this.mixBus!;
      capture = await recordPcm(context, tap, {
        channels: mode === "dual" ? 3 : mode === "dry" ? 1 : 2, maxSeconds: Math.min(180, Math.floor(128*1024*1024/(context.sampleRate*(mode==="dual"?3:mode==="dry"?1:2)*4))),
        ...(mode==="dual"?{processedSource:this.master!}:{}),
      });
      this.capture = capture;
      const current = capture;
      const result = current.result.then(async take => {
        if (!take.channels[0].length) throw new Error("La toma está vacía.");
        this.stopBeat();this.stopMetronome();
        if(mode==="dual"){const {dry,wet}=splitDualCapture(take);const dryBackup=await exportCapture(dry,true);try{return {...await exportCapture(wet,false),dryBackup,interrupted:take.interrupted};}catch{return {...dryBackup,interrupted:"La exportación procesada falló; se conservó la voz directa."};}}
        return {...await exportCapture(take,mode==="dry"),interrupted:take.interrupted};
      }).finally(() => {
        if (this.capture === current) {
          this.capture = null;
          this.stopBeat();
          this.stopMetronome();
        }
      });
      void result.catch(() => {});
      if (playBeat && this.beatBuffer) await this.playBeat();
      this.startMetronome();
      return { result };
    } catch (error) {
      capture?.abort();
      this.stopBeat();
      this.stopMetronome();
      throw error;
    } finally { this.startingTake = false; }
  }

  async stopTake(): Promise<void> {
    if (!this.capture) return;
    await this.capture.stop();
  }

  async convertToWav(blob: Blob): Promise<Blob> {
    if (blob.type === "audio/wav") return blob;
    const context = await this.ensureContext();
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    return audioBufferToWav(buffer);
  }

  async analyzeTake(blob: Blob, points = 96): Promise<TakeAnalysis> {
    const context = await this.ensureContext();
    const bytes = await blob.arrayBuffer();
    const buffer = await context.decodeAudioData(bytes.slice(0));

    const safePoints = Math.max(24, Math.min(240, Math.floor(points)));
    const samplesPerPoint = Math.max(
      1,
      Math.floor(buffer.length / safePoints),
    );
    const peaks: number[] = [];

    for (let point = 0; point < safePoints; point += 1) {
      const start = point * samplesPerPoint;
      const end =
        point === safePoints - 1
          ? buffer.length
          : Math.min(buffer.length, start + samplesPerPoint);

      let peak = 0;

      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        const samples = buffer.getChannelData(channel);
        for (let index = start; index < end; index += 1) {
          peak = Math.max(peak, Math.abs(samples[index] ?? 0));
        }
      }

      peaks.push(Math.min(1, peak));
    }

    const maxPeak = Math.max(0.0001, ...peaks);
    const normalized = peaks.map((peak) => Math.min(1, peak / maxPeak));

    return {
      duration: buffer.duration,
      peaks: normalized,
    };
  }

  getPitchReading(): PitchReading | null {
    if (!this.pitchAnalyser || !this.context || !this.micStream?.getAudioTracks().some(track => track.readyState === "live")) return null;
    if (!this.pitchWorker && !this.pitchWorkerUnavailable) {
      try {
        this.pitchWorker = new Worker(new URL("./zk-next/pitch.worker.ts", import.meta.url), {type:"module"});
        this.pitchWorker.onmessage = (event:MessageEvent<PitchReading|null>) => {
          this.cachedPitch=event.data; this.pitchPending=false;
          this.sendCorrection(this.cachedPitch);
        };
        this.pitchWorker.onerror = () => {
          this.pitchWorker?.terminate();this.pitchWorker=null;this.pitchPending=false;this.pitchWorkerUnavailable=true;this.cachedPitch=null;
        };
      } catch { this.pitchWorkerUnavailable=true; }
    }
    if (this.pitchPending) return this.cachedPitch;
    const values = new Float32Array(this.pitchAnalyser.fftSize);
    this.pitchAnalyser.getFloatTimeDomainData(values);
    if (!this.pitchWorker) { const reading=detectPitchYin(values,this.context.sampleRate);this.cachedPitch=reading;this.sendCorrection(reading);return reading; }
    this.pitchPending=true;
    this.pitchWorker.postMessage({samples:values,sampleRate:this.context.sampleRate},[values.buffer]);
    return this.cachedPitch;
  }

  getInputMetrics(): InputMetrics {
    if (!this.inputAnalyser) {
      return { level: 0, peak: 0, clipping: false };
    }

    const values = new Float32Array(this.inputAnalyser.fftSize);
    this.inputAnalyser.getFloatTimeDomainData(values);

    let sum = 0;
    let peak = 0;

    for (const value of values) {
      sum += value * value;
      peak = Math.max(peak, Math.abs(value));
    }

    return {
      level: Math.min(1, Math.sqrt(sum / values.length) * 3.5),
      peak: Math.min(1, peak),
      clipping: peak >= 0.985,
    };
  }

  getInputLevel(): number {
    return this.getInputMetrics().level;
  }

  dispose(): void {
    this.parallelVocal?.port.close();this.parallelVocal=null;
    this.dynamicDeesser?.port.close();this.dynamicDeesser=null;
    this.pitchShift?.port.close();
    this.pitchShift=null;
    this.pitchWorker?.terminate();
    this.pitchWorker=null;
    this.pitchPending=false;
    this.cachedPitch=null;
    this.capture?.abort();
    this.capture = null;
    this.stopBeat();
    this.stopMetronome();
    this.disconnectMicrophone();

    if (this.context) {
      if(this.context.state!=="closed")void this.context.close().catch(()=>{});
      this.context = null;
      this.contextTask = null;
      this.analyser = null;
      this.inputAnalyser = null;
      this.pitchAnalyser = null;
    }
  }
}
