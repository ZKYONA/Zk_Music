import {VocalCompPanel} from "./VocalCompPanel";
import type {CaptureExport} from "./audio/zk-next/captureExport";
import {evaluateMicCheck,type MicCheck,type InputSnapshot} from "./audio/zk-next/micCheck";
import {SignaturePanel} from "./SignaturePanel";
import {loadSignature,saveSignature,recommendSignature,recordSignature,type Signature} from "./audio/zk-next/signature";
import {COMPOSITION_NAMES} from "./audio/zk-next/voiceProducer";
import {HIT_DETAILS} from "./audio/zk-next/hitLab";
import {BEAT_GENRES,BEAT_GENRE_NAMES,BEAT_MOODS,BEAT_MOOD_NAMES,BEAT_TEMPOS,type BeatGenre,type BeatMood} from "./audio/zk-next/beatAssistant";
import type {VocalDelivery} from "./audio/zk-next/vocalTiming";
import type {VoiceProductionOptions} from "./audio/zk-next/voiceProducerClient";
import {StudioGuide,loadStudioMode,saveStudioMode,type StudioMode} from "./StudioGuide";
import {MAX_TRACKS} from "./audio/zk-next/studioLimits";
import {putStoredTakes} from "./storage/takeStore";
import {Songwriter} from "./Songwriter";
import {StudioMenu,type StudioPage} from "./StudioMenu";
import {InstallStudio} from "./InstallStudio";
import {MixStudio} from "./MixStudio";
import type {RenderedMix} from "./audio/zk-next/mixClient";
import {DEFAULT_CORRECTION,type CorrectionSettings} from "./audio/zk-next/correction";
import { TakeEditor } from "./TakeEditor";
import type { EditedAudio } from "./audio/zk-next/editClient";
import { useEffect, useMemo, useRef, useState } from "react";
import { RecordingControls } from "./RecordingControls";
import { PitchMonitor } from "./PitchMonitor";
import { TuningControls } from "./TuningControls";
import { TakeLibrary, type RecordedTake } from "./TakeLibrary";
import { loadStudioPreferences, saveStudioPreferences } from "./preferences";
import {
  deleteStoredTake,
  listStoredTakes,
  putStoredTake,
  type StoredTake,
} from "./storage/takeStore";
import {
  AudioEngine,
  type AmbienceSettings,
  type CaptureMode,
  type PitchReading,
  type VocalFxSettings,
} from "./audio/AudioEngine";
import {
  PERFORMANCE_PROFILES,
  detectDefaultProfile,
  type PerformanceProfile,
} from "./audio/performance";
import { VOCAL_PRESETS } from "./audio/presets";
import {
  VOICE_ENHANCEMENT_PROFILES,
  type VoiceEnhancementMode,
} from "./audio/enhancement";
import {
  VOICE_CHARACTER_PROFILES,
  type VoiceCharacterMode,
} from "./audio/characters";
import {
  DEFAULT_TUNING,
  type ScaleMode,
  type TuningSettings,
} from "./audio/tuning";

const INITIAL_FX: VocalFxSettings = {
  highPass: 80,
  low: 0,
  mid: 1,
  high: 1.5,
  compression: 35,
  parallel: 0,
  output: -1,
};

const INITIAL_AMBIENCE: AmbienceSettings = {
  reverb: 12,
  delay: 7,
  delayMs: 145,
  feedback: 18,
};

function formatDb(value: number): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(1)} dB`;
}

function formatPeakDb(peak: number): string {
  const db = 20 * Math.log10(Math.max(peak, 0.0001));
  return `${db.toFixed(1)} dBFS`;
}

function formatRecordingTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const remaining = whole % 60;
  return `${minutes}:${remaining.toString().padStart(2, "0")}`;
}

export default function App() {
  const savedPreferences = useMemo(() => loadStudioPreferences(), []);
  const initialProfile = useMemo(
    () => savedPreferences.profile ?? detectDefaultProfile(),
    [savedPreferences],
  );
  const engineRef = useRef<AudioEngine | null>(null);

  if (!engineRef.current) {
    engineRef.current = new AudioEngine(initialProfile);
    engineRef.current.setVoiceCharacter(savedPreferences.voiceCharacter ?? "natural");
    void engineRef.current.setEnhancementMode(savedPreferences.enhancement ?? "flagship");
    void engineRef.current.setInputDevice(savedPreferences.inputDeviceId ?? "");
  }

  const [profile, setProfile] = useState<PerformanceProfile>(
    savedPreferences.profile ?? initialProfile,
  );
  const [fx, setFx] = useState<VocalFxSettings>(
    savedPreferences.fx ?? INITIAL_FX,
  );
  const [enhancement, setEnhancement] = useState<VoiceEnhancementMode>(
    savedPreferences.enhancement ?? "flagship",
  );
  const [voiceCharacter, setVoiceCharacter] = useState<VoiceCharacterMode>(
    savedPreferences.voiceCharacter ?? "natural",
  );
  const [ambience, setAmbience] = useState<AmbienceSettings>(
    savedPreferences.ambience ?? INITIAL_AMBIENCE,
  );
  const [micReady, setMicReady] = useState(false);
  const [inputDevices, setInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [inputDeviceId, setInputDeviceId] = useState(
    savedPreferences.inputDeviceId ?? "",
  );
  const [beatName, setBeatName] = useState("");
  const [beatVolume, setBeatVolume] = useState(savedPreferences.beatVolume ?? 85);
  const [metronome, setMetronome] = useState(savedPreferences.metronome ?? false);
  const [bpm, setBpm] = useState(savedPreferences.bpm ?? 120);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [captureMode, setCaptureMode] = useState<CaptureMode>("mix");
  const recordingLock = useRef(false);
  const stopLock = useRef(false);
  const [monitor, setMonitor] = useState(savedPreferences.monitor ?? false);
  const [calibrating, setCalibrating] = useState(false);
  const micCheckQuiet=useRef<{samples:InputSnapshot[];stream:MediaStream}|null>(null);
  const micCheckLock=useRef(false);
  const [micCheckStep,setMicCheckStep]=useState<"quiet"|"voice"|"done">("quiet");
  const [micCheckReport,setMicCheckReport]=useState<MicCheck|null>(null);

  const [takes, setTakes] = useState<RecordedTake[]>([]);
  const [editingId,setEditingId] = useState<string|null>(null);
  const [mixOpen,setMixOpen]=useState(false);
  const [quickGenre,setQuickGenre]=useState<BeatGenre>("reggaeton"),[quickMood,setQuickMood]=useState<BeatMood>("dark"),[quickDelivery,setQuickDelivery]=useState<VocalDelivery>("rap");
  const [quickRecording,setQuickRecording]=useState(false);
  const [signature,setSignature]=useState(loadSignature),[applySignature,setApplySignature]=useState(false);
  const signatureRecommendation=recommendSignature(signature);
  function changeSignature(p:Signature){setSignature(p);if(!p.enabled||(!recommendSignature(p).composition&&!recommendSignature(p).mix))setApplySignature(false);if(!saveSignature(p))setError("No se pudieron guardar las preferencias musicales.");}
  function learnSignature(choice:Parameters<typeof recordSignature>[1]){if(!signature.enabled)return;changeSignature(recordSignature(signature,choice));}
  const [quickSplit,setQuickSplit]=useState(false),[quickCompare,setQuickCompare]=useState(false),[quickAutoSelect,setQuickAutoSelect]=useState(false),[quickImprove,setQuickImprove]=useState(true),[quickFlow,setQuickFlow]=useState(true),[quickHarmonyPlan,setQuickHarmonyPlan]=useState(true),[quickNeural,setQuickNeural]=useState(false),[quickVocalFx,setQuickVocalFx]=useState(true),[quickMixSelect,setQuickMixSelect]=useState(false);
  const [beatSeconds,setBeatSeconds]=useState(30),[quickBeatBpm,setQuickBeatBpm]=useState(94),[beatRoot,setBeatRoot]=useState("9:minor");
  const [pendingProduction,setPendingProduction]=useState<{id:string;options:VoiceProductionOptions}|null>(null);
  const [activePage,setActivePage]=useState<StudioPage>("record");
  const [studioMode,setStudioMode]=useState<StudioMode>(loadStudioMode);
  function changeStudioMode(mode:StudioMode){setStudioMode(mode);saveStudioMode(mode);}
  function prepareDual(){if(recording||busy||mixOpen||editingTake||calibrating)return;setCaptureMode("dual");setStatus("Dual PRO preparado. Pulsa Grabar cuando estés listo.");navigate("record");}
  const [mixNavigation,setMixNavigation]=useState<{page:"mix"|"beat"|"projects";request:number}>({page:"mix",request:0});
  const navigationSequence=useRef(0);
  const mixRegion=useRef<HTMLDivElement|null>(null);
  const recordRegion=useRef<HTMLElement|null>(null);
  const editingTake = takes.find(take=>take.id===editingId);
  const takeUrlsRef = useRef(new Set<string>());
  const renameTimersRef = useRef(new Map<string, number>());
  const deletingTakesRef=useRef(new Set<string>());
  const lastPitchUpdateRef = useRef(0);
  const [level, setLevel] = useState(0);
  const [peak, setPeak] = useState(0);
  const [clipping, setClipping] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [pitchReading, setPitchReading] = useState<PitchReading | null>(null);
  const [tuning, setTuning] = useState<TuningSettings>(
    savedPreferences.tuning ?? DEFAULT_TUNING,
  );
  const [correction,setCorrection]=useState<CorrectionSettings>(DEFAULT_CORRECTION);
  const [status, setStatus] = useState("Listo para crear.");
  const [error, setError] = useState("");

  useEffect(()=>{engineRef.current?.setCorrection(correction,tuning);},[correction,tuning]);
  useEffect(()=>{if(mixOpen&&mixNavigation.page==="mix")mixRegion.current?.scrollIntoView({block:"start",behavior:"instant"});},[mixOpen,mixNavigation]);

  useEffect(() => {
    engineRef.current?.setProfile(profile);
  }, [profile]);

  useEffect(() => {
    engineRef.current?.applyFx(fx);
  }, [fx]);

  useEffect(() => {
    engineRef.current?.setAmbience(ambience);
  }, [ambience]);

  useEffect(() => {
    engineRef.current?.setMonitor(monitor);
  }, [monitor]);

  useEffect(() => {
    engineRef.current?.setBeatVolume(beatVolume / 100);
  }, [beatVolume]);

  useEffect(() => {
    engineRef.current?.setMetronome(metronome, bpm);
  }, [metronome, bpm]);

  useEffect(() => {
    saveStudioPreferences({
      profile,
      fx,
      enhancement,
      voiceCharacter,
      ambience,
      beatVolume,
      metronome,
      bpm,
      monitor,
      inputDeviceId,
      tuning,
    });
  }, [
    profile,
    fx,
    enhancement,
    voiceCharacter,
    ambience,
    beatVolume,
    metronome,
    bpm,
    monitor,
    inputDeviceId,
    tuning,
  ]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const stored = await listStoredTakes();
        if (cancelled) return;
        const restored = stored.map((take) => {
          const url = URL.createObjectURL(take.blob);
          takeUrlsRef.current.add(url);
          return { ...take, url };
        });
        setTakes(current => [...current, ...restored.filter(take => !current.some(item => item.id === take.id))]);
        if (restored.length > 0) {
          setStatus(`${restored.length} toma${restored.length === 1 ? "" : "s"} restaurada${restored.length === 1 ? "" : "s"} localmente.`);
        }
      } catch {
        // IndexedDB may be unavailable in restricted/private browser modes.
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    void refreshInputDevices();

    const mediaDevices = navigator.mediaDevices;
    const handleDeviceChange = () => {
      void refreshInputDevices();
    };

    mediaDevices?.addEventListener?.("devicechange", handleDeviceChange);
    return () => {
      mediaDevices?.removeEventListener?.("devicechange", handleDeviceChange);
    };
  }, []);

  useEffect(() => {
    let frame = 0;
    let lastMeter = 0;
    const tick = (timestamp: number) => {
      frame = requestAnimationFrame(tick);
      if (timestamp - lastMeter < 50) return;
      lastMeter = timestamp;
      const metrics = engineRef.current?.getInputMetrics();
      setMicReady(engineRef.current?.hasLiveMicrophone() ?? false);
      setLevel(metrics?.level ?? 0);
      setPeak(metrics?.peak ?? 0);
      setClipping(metrics?.clipping ?? false);

      if (timestamp - lastPitchUpdateRef.current >= 80) {
        setPitchReading(engineRef.current?.getPitchReading() ?? null);
        lastPitchUpdateRef.current = timestamp;
      }

    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!recording) return;

    const startedAt = performance.now();
    setRecordingSeconds(0);

    const timer = window.setInterval(() => {
      setRecordingSeconds((performance.now() - startedAt) / 1000);
    }, 100);

    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      takeUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      takeUrlsRef.current.clear();
      renameTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      renameTimersRef.current.clear();
    };
  }, []);

  function setFxValue<K extends keyof VocalFxSettings>(
    key: K,
    value: VocalFxSettings[K],
  ) {
    setFx((current) => ({ ...current, [key]: value }));
  }

  function setAmbienceValue<K extends keyof AmbienceSettings>(
    key: K,
    value: AmbienceSettings[K],
  ) {
    setAmbience((current) => ({ ...current, [key]: value }));
  }

  function selectVoiceCharacter(mode: VoiceCharacterMode) {
    engineRef.current?.setVoiceCharacter(mode);
    setVoiceCharacter(mode);
    setStatus("Carácter de voz: " + VOICE_CHARACTER_PROFILES[mode].name + ".");
  }

  async function refreshInputDevices() {
    try {
      const devices = await engineRef.current?.listInputDevices();
      const nextDevices = devices ?? [];
      setInputDevices(nextDevices);

      const savedDevice =
        inputDeviceId &&
        nextDevices.find((device) => device.deviceId === inputDeviceId);

      if (savedDevice) return;

      if (nextDevices.length > 0) {
        const preferred =
          nextDevices.find((device) => device.deviceId === "default") ??
          nextDevices[0];
        if (!recordingLock.current) {
          await engineRef.current?.setInputDevice(preferred.deviceId);
          setInputDeviceId(preferred.deviceId);
        }
      }
    } catch {
      setInputDevices([]);
    }
  }

  async function changeInputDevice(deviceId: string) {
    if(calibrating||micCheckLock.current)return;
    micCheckQuiet.current=null;setMicCheckStep("quiet");setMicCheckReport(null);
    setError("");
    try {
      await engineRef.current?.setInputDevice(deviceId);
      setInputDeviceId(deviceId);
      const selected = inputDevices.find((device) => device.deviceId === deviceId);
      setStatus("Entrada activa: " + (selected?.label || "micrófono seleccionado") + ".");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo cambiar el micrófono.");
    }
  }

  function navigate(page:StudioPage){
    if(page==="mix"||page==="beat"||page==="projects"){
      if(recording||busy||editingTake)return;
      engineRef.current?.stopBeat();engineRef.current?.setMonitor(false);setMonitor(false);
      setActivePage(page);setMixNavigation({page,request:++navigationSequence.current});setMixOpen(true);
      return;
    }
    setActivePage(page);
    const ids:Record<string,string>={record:"studio-create",takes:"studio-takes",voice:"studio-voice",performance:"studio-performance",ai:"studio-ai"};
    document.getElementById(ids[page])?.scrollIntoView({block:"start",behavior:"instant"});
  }
  function openMixer(){navigate("mix");}
  function createQuickBeat(){
    if(recordingLock.current||recording||busy||mixOpen||editingTake||calibrating)return;
    const [root,scale]=beatRoot.split(":");
    engineRef.current?.stopBeat();engineRef.current?.setMonitor(false);setMonitor(false);
    const options:VoiceProductionOptions={mode:"instrumental",voices:[],seconds:beatSeconds,genre:quickGenre,mood:quickMood,bpm:quickBeatBpm,strength:0,arranged:true,harmonicPlanning:quickHarmonyPlan,splitBeat:quickSplit,compareCompositions:quickCompare,autoSelectComposition:quickCompare&&quickAutoSelect,autoImprove:quickImprove,autoMixSelect:quickMixSelect&&!quickCompare,composition:applySignature?signatureRecommendation.composition:undefined,master:applySignature&&signatureRecommendation.mix?HIT_DETAILS[signatureRecommendation.mix].master:"balanced",key:{root:+root,scale:scale as "major"|"minor",coverage:0}};
    setPendingProduction({id:crypto.randomUUID(),options});setStatus("Generando instrumental…");setActivePage("mix");setMixNavigation({page:"mix",request:++navigationSequence.current});setMixOpen(true);
  }
  async function enableMic() {
    setError("");
    try {
      if(engineRef.current?.hasLiveMicrophone()){
        engineRef.current.disableMicrophone();micCheckQuiet.current=null;setMicCheckStep("quiet");setMicCheckReport(null);setMicReady(false);setMonitor(false);setStatus("Micrófono desconectado.");return;
      }
      await engineRef.current?.enableMicrophone();
      setMicReady(true);
      await refreshInputDevices();
      setStatus("Micrófono conectado. El audio sigue local.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo abrir el micrófono.");
    }
  }

  async function importBeat(file: File | undefined) {
    if (!file) return;
    setError("");
    setStatus("Cargando beat…");

    try {
      await engineRef.current?.loadBeat(file);
      setBeatName(file.name);
      setStatus("Beat cargado. Puedes grabar encima.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo leer el beat.");
      setStatus("Error al cargar el beat.");
    }
  }

  async function useStudioBacking(blob:Blob,name:string,tempo:number){
    if(recordingLock.current||recording||busy||calibrating||editingTake)throw new Error("Termina la operación de grabación antes de cargar la base.");
    await engineRef.current!.loadBeat(new File([blob],name,{type:"audio/wav"}));
    setBeatName(name);setBpm(tempo);setCaptureMode("dual");
    setError("");setStatus("Instrumental del estudio cargada. Proyecto guardado. Dual PRO listo para grabar.");
  }

  async function previewBeat() {
    setError("");
    try {
      await engineRef.current?.playBeat();
      setStatus("Reproduciendo beat.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo reproducir.");
    }
  }

  function stopBeat() {
    engineRef.current?.stopBeat();
    setStatus("Beat detenido.");
  }

  async function startRecording(automatic=false) {
    if (recordingLock.current || calibrating || busy || mixOpen || editingTake) return;
    const mode:CaptureMode=automatic?"dry":captureMode;
    const quick={genre:quickGenre,mood:quickMood,delivery:quickDelivery,flow:quickFlow,harmonicPlanning:quickHarmonyPlan,neuralClean:quickNeural,vocalFx:quickVocalFx,splitBeat:quickSplit,compareCompositions:quickCompare,autoSelectComposition:quickCompare&&quickAutoSelect,autoImprove:quickImprove,autoMixSelect:quickMixSelect&&!quickCompare,composition:applySignature?signatureRecommendation.composition:undefined,master:applySignature&&signatureRecommendation.mix?HIT_DETAILS[signatureRecommendation.mix].master:"balanced" as const};
    setQuickRecording(automatic);
    recordingLock.current = true;
    setBusy(true);
    setError("");
    try {
      if(automatic){engineRef.current!.stopBeat();engineRef.current!.setMonitor(false);setMonitor(false);}
      const session = await engineRef.current!.startTake(!automatic, mode);
      setMicReady(true);
      setRecording(true);
      setBusy(false);
      setStatus(automatic?"Grabando voz para producir · pulsa Detener y crear canción.":mode === "mix" ? "Grabando mezcla en WAV…" : mode === "dry" ? "Grabando entrada directa en WAV…" : mode==="dual"?"Grabando voz directa y procesada…": "Grabando voz procesada en WAV…");
      const {blob, analysis, interrupted, dryBackup} = await session.result;
      setRecording(false);
      setBusy(true);
      const url = URL.createObjectURL(blob);
      takeUrlsRef.current.add(url);
      const take: RecordedTake = {
        id: crypto.randomUUID(), name: `Toma ${takes.length + 1} · ${mode === "mix" ? "Mezcla" : mode === "vocal" ? "Voz" : mode==="dual"&&dryBackup?"Voz procesada · Dual":"Directa"}${interrupted?" · Parcial":""}`, url,
        type: blob.type, createdAt: Date.now(), duration: analysis.duration,
        peaks: analysis.peaks, blob, quality:analysis.quality,
      };
      const batch=[take];
      if(dryBackup){const dryUrl=URL.createObjectURL(dryBackup.blob);takeUrlsRef.current.add(dryUrl);batch.push({...take,id:crypto.randomUUID(),name:`Toma ${takes.length+1} · Directa · Dual${interrupted?" · Parcial":""}`,url:dryUrl,blob:dryBackup.blob,type:dryBackup.blob.type,duration:dryBackup.analysis.duration,peaks:dryBackup.analysis.peaks,quality:dryBackup.analysis.quality});}
      setTakes(current => [...batch, ...current]);
      try {
        await putStoredTakes(batch.map(({url:_,...stored})=>stored));
        setStatus(interrupted?"Toma parcial WAV guardada localmente. "+interrupted:dryBackup?"Dos tomas sincronizadas WAV guardadas localmente.":"Toma WAV de 24 bits guardada localmente.");
      } catch {
        setStatus("Toma disponible en esta sesión; descarga el archivo antes de cerrar.");
      }
      if(automatic){
        if(interrupted){setStatus("Se conservó la toma parcial. Puedes producirla manualmente desde el mezclador.");}
        else if(take.duration<.5){setStatus("Toma guardada, pero demasiado corta para producción automática. Graba al menos medio segundo.");}
        else{
          engineRef.current!.stopBeat();engineRef.current!.setMonitor(false);setMonitor(false);
          const options:VoiceProductionOptions={mode:"voice",voices:[{file:new File([take.blob],take.name+".wav",{type:take.blob.type}),offset:0,role:"lead",takeId:take.id}],seconds:30,genre:quick.genre,mood:quick.mood,bpm:BEAT_TEMPOS[quick.genre],delivery:quick.delivery,flow:quick.flow,harmonicPlanning:quick.harmonicPlanning,neuralClean:quick.neuralClean,vocalFx:quick.vocalFx,strength:quick.delivery==="rap"?35:80,autoTiming:true,phraseTiming:50,deess:true,duckDb:2,master:quick.master,doubleVoice:false,splitBeat:quick.splitBeat,compareCompositions:quick.compareCompositions,autoSelectComposition:quick.autoSelectComposition,autoImprove:quick.autoImprove,autoMixSelect:quick.autoMixSelect,composition:quick.composition};
          setPendingProduction({id:crypto.randomUUID(),options});setActivePage("mix");setMixNavigation({page:"mix",request:++navigationSequence.current});setMixOpen(true);setStatus("Voz capturada. Creando beat, afinación, mezcla y master automáticamente…");
        }
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo completar la grabación.");
    } finally {
      setRecording(false);
      setBusy(false);
      recordingLock.current = false;
      stopLock.current = false;
      setQuickRecording(false);
    }
  }

  async function stopRecording() {
    if (stopLock.current || !recordingLock.current) return;
    stopLock.current = true;
    setBusy(true);
    try { await engineRef.current!.stopTake(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo cerrar la toma."); }
    finally { stopLock.current = false; }
  }

  async function selectEnhancement(mode: VoiceEnhancementMode) {
    setError("");
    try {
      await engineRef.current?.setEnhancementMode(mode);
      setEnhancement(mode);
      setStatus("Mejora de voz: " + VOICE_ENHANCEMENT_PROFILES[mode].name + ".");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo cambiar la mejora de voz.");
    }
  }

  async function runMicCheck(){
    if(micCheckLock.current||recordingLock.current||busy||mixOpen||calibrating)return;
    micCheckLock.current=true;setCalibrating(true);setError("");
    const voice=micCheckStep==="voice"&&!!micCheckQuiet.current;
    setStatus(voice?"Habla o canta al volumen real de grabación…":"Mantén silencio mientras se mide el ambiente…");
    try{
      const engine=engineRef.current;if(!engine)throw Error("Motor no disponible.");
      const reading=await engine.measureMicStage();setMicReady(true);
      if(voice){
        const quiet=micCheckQuiet.current;
        if(!quiet||quiet.stream!==reading.stream)throw Error("La entrada cambió. Repite ambas mediciones.");
        setMicCheckReport(evaluateMicCheck(quiet.samples,reading.samples));setMicCheckStep("done");micCheckQuiet.current=null;
        setStatus("Diagnóstico de micrófono terminado. Revisa los niveles.");
      }else{
        micCheckQuiet.current=reading;setMicCheckReport(null);setMicCheckStep("voice");
        setStatus("Ambiente medido. Pulsa Medir voz y canta a tu volumen habitual.");
      }
    }catch(reason){micCheckQuiet.current=null;setMicCheckStep("quiet");setMicCheckReport(null);setError(reason instanceof Error?reason.message:"No se pudo medir la entrada.");}
    finally{micCheckLock.current=false;setCalibrating(false);}
  }

  async function calibrateRoom() {
    setError("");
    setCalibrating(true);
    setStatus("Calibrando ruido ambiente…");

    try {
      const threshold = await engineRef.current?.calibrateRoom();
      setMicReady(true);
      setStatus(
        "Sala calibrada. Umbral de ruido: " +
          (threshold?.toFixed(1) ?? "—") +
          " dB.",
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo calibrar el ruido ambiente.",
      );
    } finally {
      setCalibrating(false);
    }
  }

  function applyPreset(id: string) {
    const preset = VOCAL_PRESETS.find((item) => item.id === id);
    if (!preset) return;

    setFx({
      highPass: preset.highPass,
      low: preset.low,
      mid: preset.mid,
      high: preset.high,
      compression: preset.compression,
      parallel: fx.parallel??0,
      output: preset.output,
    });
    setStatus(`Preset “${preset.name}” aplicado.`);
  }

  function renameTake(id: string, name: string) {
    if(deletingTakesRef.current.has(id))return;
    const target=takes.find(t=>t.id===id);if(!target)return;
    const next={...target,name:name.slice(0,180)};
    setTakes(current=>current.map(t=>t.id===id?{...t,name:next.name}:t));
    const previous=renameTimersRef.current.get(id);if(previous!==undefined)window.clearTimeout(previous);
    const timer=window.setTimeout(()=>{
      renameTimersRef.current.delete(id);
      if(deletingTakesRef.current.has(id))return;
      const {url:_url,...stored}=next;
      void putStoredTake(stored).catch(()=>setError("No se pudo guardar el nuevo nombre de la toma."));
    },450);
    renameTimersRef.current.set(id,timer);
  }

  async function saveEditedTake(result:EditedAudio) {
    if(!editingTake) return;
    const url=URL.createObjectURL(result.blob);takeUrlsRef.current.add(url);
    const take:RecordedTake={id:crypto.randomUUID(),name:editingTake.name+" · Editada",url,type:result.blob.type,createdAt:Date.now(),duration:result.analysis.duration,peaks:result.analysis.peaks,blob:result.blob};
    setTakes(current=>[take,...current]);
    const {url:_url,...stored}=take;
    try{await putStoredTake(stored);setStatus("Copia editada guardada localmente.");}
    catch{setStatus("Copia disponible en esta sesión; descarga antes de cerrar.");}
    setEditingId(null);
  }

  async function saveCompTake(result:CaptureExport){
    const url=URL.createObjectURL(result.blob);takeUrlsRef.current.add(url);
    const take:RecordedTake={id:crypto.randomUUID(),name:"Voz compuesta · "+new Date().toLocaleTimeString("es-CL"),url,type:result.blob.type,createdAt:Date.now(),duration:result.analysis.duration,peaks:result.analysis.peaks,blob:result.blob,quality:result.analysis.quality};
    setTakes(current=>[take,...current]);
    const {url:_,...stored}=take;
    try{await putStoredTake(stored);setStatus("Toma compuesta WAV guardada localmente.");}
    catch{setStatus("Toma compuesta disponible en esta sesión; descarga antes de cerrar.");}
  }

  async function saveMix(result:RenderedMix) {
    const url=URL.createObjectURL(result.blob);takeUrlsRef.current.add(url);
    const take:RecordedTake={id:crypto.randomUUID(),name:"Mezcla "+new Date().toLocaleTimeString("es-CL"),url,type:result.blob.type,createdAt:Date.now(),duration:result.analysis.duration,peaks:result.analysis.peaks,blob:result.blob};
    setTakes(current=>[take,...current]);const {url:_url,...stored}=take;
    try{await putStoredTake(stored);setStatus("Mezcla guardada localmente.");}
    catch{setStatus("Mezcla disponible en esta sesión; descarga antes de cerrar.");}
    // Keep the arrangement open after exporting, so it can be saved as a project.
  }

  async function deleteTake(id: string) {
    if(deletingTakesRef.current.has(id))return;
    const target=takes.find(t=>t.id===id);if(!target)return;
    deletingTakesRef.current.add(id);
    const timer=renameTimersRef.current.get(id);if(timer!==undefined)window.clearTimeout(timer);renameTimersRef.current.delete(id);
    try{
      await deleteStoredTake(id);
      if(editingId===id)setEditingId(null);
      URL.revokeObjectURL(target.url);takeUrlsRef.current.delete(target.url);
      setTakes(current=>current.filter(t=>t.id!==id));setStatus("Toma eliminada del almacenamiento local.");
    }catch{setError("No se pudo eliminar la toma del almacenamiento. Se conserva en la biblioteca.");}
    finally{deletingTakesRef.current.delete(id);}
  }

  function downloadTake(take: RecordedTake) {
    const extension = take.type.includes("wav") ? "wav" : take.type.includes("mp4") ? "m4a" : "webm";
    const anchor = document.createElement("a");
    anchor.href = take.url;
    anchor.download = `${take.name.trim() || "zk-music-take"}.${extension}`;
    anchor.click();
  }

  async function downloadWavTake(take: RecordedTake) {
    setError("");
    setStatus("Preparando WAV localmente…");

    try {
      const wav = await engineRef.current!.convertToWav(take.blob);
      const url = URL.createObjectURL(wav);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${take.name.trim() || "zk-music-take"}.wav`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus("WAV exportado.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo exportar a WAV.");
    }
  }

  return (
    <main className="app-shell sakura-studio japan-pro">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">ZK<span aria-hidden="true" className="brand-wave">⌁</span></div>
          <div>
            <strong>ZK Music PRO</strong>
            <span>音楽 · Desktop Studio</span>
          </div>
        </div>

        <StudioMenu active={activePage} locked={recording||busy||!!editingTake} onNavigate={navigate} takes={takes.length}/>

        <section className="privacy-card">
          <span className="status-dot" />
          <div>
            <strong>Local-first</strong>
            <p>Tu audio y tus proyectos permanecen en este dispositivo.</p>
          </div>
        </section>
        {navigator.userAgent.includes("Electron/")?<section className="install-studio" aria-label="Aplicación de escritorio"><strong>ZK Music PRO · Desktop</strong><small>Windows · motor local</small><p>Sin navegador externo. Tus proyectos se guardan en el perfil local de la aplicación.</p></section>:<InstallStudio />}
      </aside>

      <section className="workspace">
        <header className="topbar sakura-hero">
          <div>
            <p className="eyebrow">ZK MUSIC / ESTUDIO LOCAL</p>
            <h1>ZK Music <em>PRO</em> <span lang="ja">音楽</span></h1>
            <p className="studio-tagline">De tu voz a una canción.</p>
          </div>
          <div className="engine-state">
            <span className={micReady ? "status-dot live" : "status-dot"} />
            {micReady ? "Micrófono listo" : "Motor local"}
          </div>
        </header>

        <div className="japan-dashboard">
          <section className="producer-home studio-anchor" id="studio-create" aria-label="Grabar y producir automáticamente">
            <header className="producer-heading"><div><p className="eyebrow">ZK / AUTO PRODUCER · 録音</p><h2>Grabar y crear canción</h2><p>Tu interpretación, tu beat, tu master.</p></div><span className="producer-local"><span className="status-dot live"/> LOCAL</span></header>
            <div className="japan-capture-grid">
              <div className="japan-orb-wrap">
                <button aria-label={quickRecording&&recording?"Detener y crear canción":"Grabar y crear canción"} className={"japan-record-orb"+(quickRecording&&recording?" is-recording":"")} disabled={quickRecording&&recording?busy:recording||busy||calibrating||!!editingTake||mixOpen} onClick={()=>quickRecording&&recording?void stopRecording():void startRecording(true)}>
                 <svg aria-hidden="true" viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.8">{quickRecording&&recording?<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>:<><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-4 0h8"/></>}</svg>
                 <strong>{quickRecording&&recording?"Detener":"Grabar"}</strong><small lang="ja">{quickRecording&&recording?"停止":"録音"}</small>
                </button>
              </div>
              <div className="japan-input-console">
                <div className="producer-capture-top"><span>{quickRecording&&recording?"● GRABANDO":micReady?"MIC CONECTADO":"NIVEL DEL MICRÓFONO"}</span><strong>{quickRecording&&recording?formatRecordingTime(recordingSeconds):"0:00"}</strong></div>
                <div className="japan-leds" role="progressbar" aria-label="Nivel para producción rápida" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level*100)}>{Array.from({length:24},(_,k)=><i key={k} className={k<Math.round(level*24)?"on":""} style={{backgroundColor:k<16?"#43df9c":k<21?"#e6c858":"#f17970"}}/>)}</div>
                <div className="japan-input-meta"><small>{clipping?"CLIP · baja la entrada":formatPeakDb(peak)}</small><button className="ghost-button" disabled={recording||busy||mixOpen||calibrating} onClick={enableMic}>{micReady?"Desconectar micrófono":"Conectar micrófono"}</button></div>
                <details className="creative-assist"><summary>Diagnóstico de micrófono PRO</summary><p className="quality-note">Primero mantén silencio y después canta o habla a tu volumen habitual. No modifica la ganancia física.</p>
                <button className="ghost-button" disabled={recording||busy||mixOpen||calibrating} onClick={()=>void runMicCheck()}>{micCheckStep==="voice"?"Medir voz":micCheckStep==="done"?"Repetir prueba":"Medir ambiente"}</button>
                {micCheckReport&&<div role="status"><strong>{micCheckReport.message}</strong><div className="master-review-grid"><div><small>Pico</small><strong>{micCheckReport.peakDb.toFixed(1)} dBFS</strong></div><div><small>Voz RMS</small><strong>{micCheckReport.voiceDb.toFixed(1)} dBFS</strong></div><div><small>Ambiente RMS</small><strong>{micCheckReport.noiseDb.toFixed(1)} dBFS</strong></div><div><small>Contraste estimado</small><strong>{micCheckReport.contrastDb===null?"No medible":micCheckReport.contrastDb.toFixed(1)+" dB"}</strong></div></div></div>}
                </details>
                <label className="control"><span><strong>Entrada de audio</strong></span><select aria-label="Entrada de producción rápida" value={inputDeviceId} disabled={recording||busy||mixOpen||calibrating||!inputDevices.length} onChange={e=>void changeInputDevice(e.target.value)}>{inputDevices.length?inputDevices.map((d,k)=><option key={d.deviceId||k} value={d.deviceId}>{d.label||"Micrófono "+(k+1)}</option>):<option value="">Micrófono predeterminado</option>}</select></label>
              </div>
            </div>
            <div className="producer-fields">
              <label className="control"><span><strong>Género</strong></span><select aria-label="Género de grabación automática" value={quickGenre} disabled={recording||busy||mixOpen} onChange={e=>{const g=e.target.value as BeatGenre;setQuickGenre(g);setQuickBeatBpm(BEAT_TEMPOS[g]);}}>{BEAT_GENRES.map(g=><option key={g} value={g}>{BEAT_GENRE_NAMES[g]}</option>)}</select></label>
              <label className="control"><span><strong>Estilo</strong></span><select aria-label="Estilo de grabación automática" value={quickMood} disabled={recording||busy||mixOpen} onChange={e=>setQuickMood(e.target.value as BeatMood)}>{BEAT_MOODS.map(m=><option key={m} value={m}>{BEAT_MOOD_NAMES[m]}</option>)}</select></label>
              <label className="control"><span><strong>Interpretación</strong></span><select aria-label="Interpretación de grabación automática" value={quickDelivery} disabled={recording||busy||mixOpen} onChange={e=>setQuickDelivery(e.target.value as VocalDelivery)}><option value="rap">Chanteo / rap</option><option value="melodic">Melódica / cantada</option></select></label>
            </div>
            <small className="japan-note">{mixOpen?"Cierra el mezclador para una nueva toma.":"La instrumental se genera al detener la grabación. Usa audífonos."}</small>
          </section>
          <section className="producer-home japan-beat" aria-label="Generador rápido de beat">
            <header className="producer-heading"><div><p className="eyebrow">ZK / BEAT LAB · ビート</p><h2>Generador de Beat</h2><p>Instrumental desde cero.</p></div></header>
            <div className="japan-beat-fields">
              <label className="control"><span><strong>Tempo</strong><output>{quickBeatBpm} BPM</output></span><input aria-label="BPM del beat rápido" type="range" min={60} max={200} value={quickBeatBpm} disabled={recording||busy||mixOpen} onChange={e=>setQuickBeatBpm(+e.target.value)}/></label>
              <label className="control"><span><strong>Tonalidad</strong></span><select aria-label="Tonalidad del beat rápido" value={beatRoot} disabled={recording||busy||mixOpen} onChange={e=>setBeatRoot(e.target.value)}>{["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"].flatMap((name,k)=>["minor","major"].map(scale=><option key={k+":"+scale} value={k+":"+scale}>{name} {scale==="minor"?"menor":"mayor"}</option>))}</select></label>
              <label className="control"><span><strong>Duración</strong></span><select aria-label="Duración del beat rápido" value={beatSeconds} disabled={recording||busy||mixOpen} onChange={e=>setBeatSeconds(+e.target.value)}>{(quickCompare?[15,30]:[15,30,60,90,120,180]).map(s=><option key={s} value={s}>{s} s</option>)}</select></label>
            </div>
            <label className="toggle-row"><input type="checkbox" aria-label="Pistas independientes PRO" checked={quickSplit} disabled={recording||busy||mixOpen} onChange={e=>setQuickSplit(e.target.checked)}/><span>Pistas independientes PRO</span></label>
            <label className="toggle-row"><input type="checkbox" aria-label="Comparar composiciones rápidas" checked={quickCompare} disabled={recording||busy||mixOpen} onChange={e=>{setQuickCompare(e.target.checked);if(e.target.checked&&beatSeconds>30)setBeatSeconds(30);}}/><span>Composition Lab · 3 arreglos (máx. 30 s)</span></label>
            {quickCompare&&<label className="toggle-row"><input type="checkbox" aria-label="Guardar recomendación rápida automática" checked={quickAutoSelect} disabled={recording||busy||mixOpen} onChange={e=>setQuickAutoSelect(e.target.checked)}/><span>Guardar recomendación técnica si hay ventaja clara</span></label>}
            {signature.enabled&&<label className="toggle-row"><input type="checkbox" aria-label="Aplicar mi sonido Signature" checked={applySignature} disabled={recording||busy||mixOpen||(!signatureRecommendation.composition&&!signatureRecommendation.mix)} onChange={e=>setApplySignature(e.target.checked)}/><span>Aplicar mi sonido Signature{applySignature?" · "+(signatureRecommendation.composition?COMPOSITION_NAMES[signatureRecommendation.composition]:"Clásica")+" / "+(signatureRecommendation.mix?HIT_DETAILS[signatureRecommendation.mix].name:"Equilibrado"):""}</span></label>}
            <label className="toggle-row"><input type="checkbox" aria-label="Adaptar beat rápido al fraseo" checked={quickFlow} disabled={recording||busy||mixOpen} onChange={e=>setQuickFlow(e.target.checked)}/><span>Flow Intelligence · adaptar beat a tu grabación</span></label>
            <label className="toggle-row"><input type="checkbox" aria-label="Plan armónico automático rápido" checked={quickHarmonyPlan} disabled={recording||busy||mixOpen} onChange={e=>setQuickHarmonyPlan(e.target.checked)}/><span>Harmonic Intelligence · planificar progresión completa</span></label>
            <label className="toggle-row"><input type="checkbox" aria-label="Limpieza neuronal rápida" checked={quickNeural} disabled={recording||busy||mixOpen} onChange={e=>setQuickNeural(e.target.checked)}/><span>Neural Voice · limpieza automática protegida (experimental)</span><small>Voces de hasta 30 s. Si no mejora los indicadores acústicos, conserva el audio original para la afinación.</small></label>
            <label className="toggle-row"><input type="checkbox" aria-label="Efectos vocales adaptativos rápidos" checked={quickVocalFx} disabled={recording||busy||mixOpen} onChange={e=>setQuickVocalFx(e.target.checked)}/><span>Vocal FX Intelligence · efectos adaptativos editables</span></label>
            <label className="toggle-row"><input type="checkbox" aria-label="Selección automática de mezcla rápida" checked={quickMixSelect&&!quickCompare} disabled={recording||busy||mixOpen||quickCompare} onChange={e=>setQuickMixSelect(e.target.checked)}/><span>Auto Mix Select · probar dos balances adicionales (hasta 60 s)</span><small>Mismo master, misma composición; conserva la mezcla inicial si no mejora técnicamente.</small></label>
            <label className="toggle-row"><input type="checkbox" aria-label="Auto Improve rápido" checked={quickImprove} disabled={recording||busy||mixOpen||quickCompare} onChange={e=>setQuickImprove(e.target.checked)}/><span>Auto Improve · control de calidad</span></label>
            <div className="japan-beat-info"><span>{BEAT_GENRE_NAMES[quickGenre]}</span><span>{BEAT_MOOD_NAMES[quickMood]}</span><span>WAV 24 bit</span></div>
            <button className="primary-button japan-generate" disabled={recording||busy||mixOpen||calibrating||!!editingTake} onClick={createQuickBeat}>Generar beat automático</button>
            <button className="ghost-button" disabled={recording||busy||!!editingTake} onClick={()=>navigate("beat")}>Abrir Beat Lab avanzado</button>
          </section>
        </div>
        <footer className="footer studio-status">
          <div role={error ? "alert" : "status"} aria-live="polite">
            <span className={error ? "status-dot error-dot" : "status-dot live"} />
            <span>{error || status}</span>
          </div>
          <span>ZK Music Studio · procesamiento local</span>
        </footer>
        {mixOpen && <div className="full-studio-region" ref={mixRegion}><MixStudio onSignatureChoice={learnSignature} guided={studioMode==="guided"} takes={takes} navigation={mixNavigation} pendingProduction={pendingProduction} onProductionConsumed={()=>setPendingProduction(null)} onSave={saveMix} onUseBacking={useStudioBacking} onClose={()=>{setMixOpen(false);setActivePage("record");recordRegion.current?.scrollIntoView({block:"start",behavior:"instant"});}}/></div>}
        <SignaturePanel profile={signature} disabled={recording||busy||mixOpen} onChange={changeSignature}/>
        <StudioGuide mode={studioMode} onMode={changeStudioMode} onNavigate={navigate} onDual={prepareDual} locked={recording||busy||calibrating||!!editingTake} mixOpen={mixOpen} micReady={micReady} beatName={beatName} takes={takes.length}/>
        <div className="studio-shortcuts" aria-label="Accesos rápidos">{([{page:"mix",label:"Mezclador",hint:`${MAX_TRACKS} pistas · EQ y dinámica`,symbol:"≡"},{page:"beat",label:"Beat Lab",hint:"Crea ritmos y melodías",symbol:"▦"},{page:"projects",label:"Proyectos",hint:"Tus sesiones locales",symbol:"◇"},{page:"voice",label:"Voces y efectos",hint:"Define tu sonido",symbol:"∿"}] as const).map(item=><button key={item.page} className={`studio-shortcut shortcut-${item.page}`} disabled={["mix","beat","projects"].includes(item.page)&&(recording||busy||!!editingTake)} onClick={()=>navigate(item.page)}><span aria-hidden="true" className="shortcut-symbol">{item.symbol}</span><span><strong>{item.label}</strong><small>{item.hint}</small></span><span aria-hidden="true" className="shortcut-arrow">↗</span></button>)}</div>
        <section className="hero-grid studio-anchor" id="studio-record" ref={recordRegion}>
          <article className="panel recorder-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">01 · GRABAR</p>
                <h2>Grabación avanzada</h2>
              </div>
              <div className="recording-meter-block">
                <div className="recording-meter-meta">
                  <span className={clipping ? "clip-warning active" : "clip-warning"}>
                    {clipping ? "CLIP" : formatPeakDb(peak)}
                  </span>
                  <span>{recording ? formatRecordingTime(recordingSeconds) : "Listo"}</span>
                </div>
                <div
                  className={clipping ? "meter clipping" : "meter"}
                  role="progressbar"
                  aria-label="Nivel de entrada del micrófono"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(level * 100)}
                >
                  <div className="meter-fill" style={{ width: `${Math.max(2, level * 100)}%` }} />
                </div>
              </div>
            </div>

            <div className="record-command-deck">
            <div className="transport recording-transport">
              <button className="ghost-button" onClick={enableMic} disabled={busy || recording || calibrating || mixOpen}>
                {micReady ? "Desactivar mic" : "Activar mic"}
              </button>
              <button className="ghost-button" onClick={previewBeat} disabled={!beatName || recording || busy || mixOpen}>
                ▶ Beat
              </button>
              <button
                className="ghost-button"
                onClick={stopBeat}
                disabled={!beatName || busy}
                aria-label="Detener beat"
              >
                ■
              </button>

              {!recording ? (
                <button className="record-button" onClick={()=>void startRecording()} disabled={busy || calibrating || !!editingTake || mixOpen}>
                  <span /> Grabar
                </button>
              ) : !quickRecording ? (
                <button className="record-button recording" onClick={stopRecording} disabled={busy}>
                  <span /> Detener
                </button>
              ) : <small>Grabación automática en el panel superior.</small>}
            </div>

            <label className="control">
              <span><strong>Modo de captura</strong><output>PCM · 24 bit</output></span>
              <select aria-label="Modo de captura" value={captureMode} disabled={recording || busy} onChange={event => setCaptureMode(event.target.value as CaptureMode)}>
                <option value="mix">Mezcla estéreo · voz + beat</option>
                <option value="vocal">Voz procesada estéreo · sin beat</option>
                <option value="dry">Entrada directa mono · sin efectos ZK</option>
                <option value="dual">Dual PRO · voz directa + procesada</option>
              </select>
              <small>El beat sigue audible. Hasta 3 min por toma según frecuencia y memoria. Dual PRO guarda dos WAV de igual duración; la cadena de efectos puede introducir latencia. La entrada directa conserva el procesamiento del dispositivo que hayas elegido.</small>
            </label>
            <label className="toggle-row">
              <input
                type="checkbox"
                checked={monitor}
                disabled={mixOpen}
                onChange={(event) => setMonitor(event.target.checked)}
              />
              <span>Monitorear mi voz</span>
              <small>Usa audífonos para evitar feedback.</small>
            </label>

            </div>
            <label className="drop-zone">
              <input
                type="file"
                accept="audio/*"
                disabled={recording || busy}
                onChange={(event) => void importBeat(event.target.files?.[0])}
              />
              <span className="drop-icon">＋</span>
              <strong>{beatName || "Importa tu beat"}</strong>
              <small>{beatName ? "Archivo cargado localmente" : "MP3, WAV, M4A y formatos compatibles"}</small>
            </label>

            <RecordingControls
              beatVolume={beatVolume}
              onBeatVolumeChange={setBeatVolume}
              metronome={metronome}
              onMetronomeChange={setMetronome}
              bpm={bpm}
              onBpmChange={setBpm}
              inputDevices={inputDevices}
              selectedInputDeviceId={inputDeviceId}
              onInputDeviceChange={(deviceId) => void changeInputDevice(deviceId)}
              inputDeviceDisabled={recording || busy || calibrating}
            />

            <PitchMonitor reading={pitchReading} active={micReady} />

            <TuningControls
              reading={pitchReading}
              settings={tuning}
              onRootChange={(root) =>
                setTuning((current) => ({ ...current, root }))
              }
              onScaleChange={(scale: ScaleMode) =>
                setTuning((current) => ({ ...current, scale }))
              }
            />

            <section className="correction-controls" aria-label="Corrección tonal experimental">
              <label className="toggle-row"><input type="checkbox" checked={correction.enabled} onChange={event=>setCorrection(old=>({...old,enabled:event.target.checked}))}/><span>Corrección tonal experimental</span><small>Usa la tonalidad elegida. Solo afecta la voz procesada; añade latencia y puede cambiar el timbre.</small></label>
              {correction.enabled && <div className="controls-grid">
                <label className="control"><span><strong>Intensidad</strong><output>{correction.amount}%</output></span><input type="range" min={0} max={100} value={correction.amount} onChange={event=>setCorrection(old=>({...old,amount:+event.target.value}))}/></label>
                <label className="control"><span><strong>Retune</strong><output>{correction.speedMs} ms</output></span><input type="range" min={10} max={250} step={5} value={correction.speedMs} onChange={event=>setCorrection(old=>({...old,speedMs:+event.target.value}))}/></label>
                <label className="control"><span><strong>Humanización</strong><output>{correction.humanize} cents</output></span><input type="range" min={0} max={30} value={correction.humanize} onChange={event=>setCorrection(old=>({...old,humanize:+event.target.value}))}/></label>
                {micReady&&!engineRef.current?.correctionAvailable()&&<small role="status">Corrección tonal no disponible en este navegador.</small>}
              </div>}
            </section>
            {!mixOpen && <button className="ghost-button studio-launch" disabled={recording || busy || !!editingTake} onClick={openMixer}>Abrir mezclador multipista</button>}
          </article>

          <div className="record-side">
            <article className="panel recording-library">
            {!takes.length&&<div className="producer-empty"><p className="eyebrow">BIBLIOTECA</p><h3>Tus grabaciones</h3><p>Las tomas originales aparecen aquí. Graba o produce una canción para empezar.</p></div>}
            <div className="studio-anchor" id="studio-takes"><VocalCompPanel takes={takes} disabled={recording||busy||mixOpen||calibrating||!!editingTake} onSave={saveCompTake}/><TakeLibrary
              takes={takes}
              onRename={renameTake}
              onEdit={id=>setEditingId(id)}
              editDisabled={recording || busy || mixOpen}
              onDownload={downloadTake}
              onDownloadWav={(take) => void downloadWavTake(take)}
              onDelete={deleteTake}
            /></div>
            </article>
            <article className="panel profile-panel studio-anchor" id="studio-performance">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">MOTOR</p>
                <h2>Rendimiento</h2>
              </div>
              <span className="chip">{PERFORMANCE_PROFILES[profile].sampleRate / 1000} kHz</span>
            </div>

            <div className="profile-list">
              {(Object.keys(PERFORMANCE_PROFILES) as PerformanceProfile[]).map((id) => (
                <button
                  key={id}
                  className={`profile-option ${profile === id ? "selected" : ""}`}
                  onClick={() => setProfile(id)}
                  disabled={recording || busy || calibrating}
                >
                  <div>
                    <strong>{PERFORMANCE_PROFILES[id].label}</strong>
                    <span>{PERFORMANCE_PROFILES[id].description}</span>
                  </div>
                  <span className="radio-dot" />
                </button>
              ))}
            </div>
            </article>
          </div>
        </section>
        {editingTake && <div className="panel editor-workspace"><TakeEditor key={editingTake.id} take={editingTake} onClose={()=>setEditingId(null)} onSave={saveEditedTake}/> </div>}



        <section className="panel enhancement-panel studio-anchor" id="studio-voice">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">02 · CALIDAD DE MICRÓFONO</p>
              <h2>Mejora de voz local</h2>
            </div>
            <span className="chip">Sin nube</span>
          </div>

          <div className="preset-row">
            {(Object.keys(VOICE_ENHANCEMENT_PROFILES) as VoiceEnhancementMode[]).map((mode) => {
              const item = VOICE_ENHANCEMENT_PROFILES[mode];
              return (
                <button
                  key={mode}
                  className={"preset-button " + (enhancement === mode ? "selected-preset" : "")}
                  onClick={() => void selectEnhancement(mode)}
                  disabled={recording || busy || calibrating}
                >
                  <strong>{item.name}</strong>
                  <small>{item.description}</small>
                </button>
              );
            })}
          </div>

          <div className="quality-actions">
            <button
              className="primary-button"
              onClick={() => void calibrateRoom()}
              disabled={recording || busy || calibrating}
            >
              {calibrating ? "Calibrando…" : "Calibrar sala"}
            </button>
            <p className="quality-note">
              Flagship Studio usa reducción de ruido del dispositivo cuando está disponible,
              puerta de ruido local, ecualización de claridad, control de sibilancia,
              compresión y limitador. “Calibrar sala” mide el ruido real de tu entorno y
              ajusta el filtro automáticamente.
            </p>
          </div>
        </section>

        <section className="panel character-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">03 · CARÁCTER Y AMBIENTE</p>
              <h2>Color de voz y espacio</h2>
            </div>
            <span className="chip">Tiempo real</span>
          </div>

          <div className="preset-row character-presets">
            {(Object.keys(VOICE_CHARACTER_PROFILES) as VoiceCharacterMode[]).map((mode) => {
              const item = VOICE_CHARACTER_PROFILES[mode];
              return (
                <button
                  key={mode}
                  className={"preset-button " + (voiceCharacter === mode ? "selected-preset" : "")}
                  onClick={() => selectVoiceCharacter(mode)}
                  aria-pressed={voiceCharacter === mode}
                >
                  <strong>{item.name}</strong>
                  <small>{item.description}</small>
                </button>
              );
            })}
          </div>

          <div className="controls-grid ambience-grid">
            <label className="control">
              <span><strong>Reverb</strong><output>{Math.round(ambience.reverb)}%</output></span>
              <input
                type="range"
                min="0"
                max="60"
                step="1"
                value={ambience.reverb}
                onChange={(event) => setAmbienceValue("reverb", Number(event.target.value))}
              />
              <small>Espacio y profundidad sin subir tu audio a la nube.</small>
            </label>

            <label className="control">
              <span><strong>Delay</strong><output>{Math.round(ambience.delay)}%</output></span>
              <input
                type="range"
                min="0"
                max="50"
                step="1"
                value={ambience.delay}
                onChange={(event) => setAmbienceValue("delay", Number(event.target.value))}
              />
              <small>Eco paralelo para melodías, ad-libs y finales de frase.</small>
            </label>

            <label className="control">
              <span><strong>Tiempo</strong><output>{Math.round(ambience.delayMs)} ms</output></span>
              <input
                type="range"
                min="60"
                max="650"
                step="5"
                value={ambience.delayMs}
                onChange={(event) => setAmbienceValue("delayMs", Number(event.target.value))}
              />
              <small>Separación temporal de cada repetición.</small>
            </label>

            <label className="control">
              <span><strong>Feedback</strong><output>{Math.round(ambience.feedback)}%</output></span>
              <input
                type="range"
                min="0"
                max="65"
                step="1"
                value={ambience.feedback}
                onChange={(event) => setAmbienceValue("feedback", Number(event.target.value))}
              />
              <small>Cuánto se repite el delay antes de apagarse.</small>
            </label>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">04 · SONIDO</p>
              <h2>Cadena vocal simple</h2>
            </div>
            <span className="chip">Tiempo real</span>
          </div>

          <div className="preset-row">
            {VOCAL_PRESETS.map((preset) => (
              <button key={preset.id} className="preset-button" onClick={() => applyPreset(preset.id)}>
                <strong>{preset.name}</strong>
                <small>{preset.description}</small>
              </button>
            ))}
            <button className={"preset-button "+(correction.enabled?"selected-preset":"")} aria-pressed={correction.enabled} onClick={()=>setCorrection(old=>({...old,enabled:!old.enabled}))}>
              <strong>Corrección tonal</strong>
              <small>Experimental · tonalidad, intensidad y retune.</small>
            </button>
          </div>

          <div className="controls-grid">
            <label className="control">
              <span><strong>Filtro</strong><output>{fx.highPass} Hz</output></span>
              <input type="range" min="40" max="180" step="1" value={fx.highPass}
                onChange={(event) => setFxValue("highPass", Number(event.target.value))} />
              <small>Limpia graves innecesarios.</small>
            </label>

            <label className="control">
              <span><strong>Graves</strong><output>{formatDb(fx.low)}</output></span>
              <input type="range" min="-8" max="8" step="0.5" value={fx.low}
                onChange={(event) => setFxValue("low", Number(event.target.value))} />
              <small>Cuerpo de la voz.</small>
            </label>

            <label className="control">
              <span><strong>Presencia</strong><output>{formatDb(fx.mid)}</output></span>
              <input type="range" min="-8" max="8" step="0.5" value={fx.mid}
                onChange={(event) => setFxValue("mid", Number(event.target.value))} />
              <small>Hace que la voz corte la mezcla.</small>
            </label>

            <label className="control">
              <span><strong>Brillo</strong><output>{formatDb(fx.high)}</output></span>
              <input type="range" min="-8" max="8" step="0.5" value={fx.high}
                onChange={(event) => setFxValue("high", Number(event.target.value))} />
              <small>Aire y definición.</small>
            </label>

            <label className="control">
              <span><strong>Compresión</strong><output>{Math.round(fx.compression)}%</output></span>
              <input type="range" min="0" max="100" step="1" value={fx.compression}
                onChange={(event) => setFxValue("compression", Number(event.target.value))} />
              <small>Nivela la interpretación.</small>
            </label>

            <label className="control">
              <span><strong>Compresión paralela</strong><output>{Math.round(fx.parallel??0)}%</output></span>
              <input aria-label="Compresión paralela vocal" type="range" min="0" max="100" step="1" value={fx.parallel??0} onChange={event=>setFxValue("parallel",Number(event.target.value))}/>
              <small>Mezcla la señal vocal directa de esta etapa con una copia comprimida, para ganar cuerpo sin perder ataques. Usa audífonos al monitorizar.</small>
            </label>
            <label className="control">
              <span><strong>Salida</strong><output>{formatDb(fx.output)}</output></span>
              <input type="range" min="-12" max="3" step="0.5" value={fx.output}
                onChange={(event) => setFxValue("output", Number(event.target.value))} />
              <small>Ganancia final de la voz.</small>
            </label>
          </div>
        </section>

        <Songwriter/>

      </section>
    </main>
  );
}
