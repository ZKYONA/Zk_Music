import type {TakeQuality} from "./audio/zk-next/takeQuality";
import {useState} from "react";
export interface RecordedTake {
  id: string;
  name: string;
  url: string;
  type: string;
  createdAt: number;
  duration: number;
  peaks: number[];
  blob: Blob;
  quality?:TakeQuality;
}

interface TakeLibraryProps {
  takes: RecordedTake[];
  onRename: (id: string, name: string) => void;
  onEdit: (id:string)=>void;
  editDisabled?:boolean;
  onDownload: (take: RecordedTake) => void;
  onDownloadWav: (take: RecordedTake) => void;
  onDelete: (id: string) => Promise<void>;
}

function formatTakeTime(timestamp: number): string {
  return new Intl.DateTimeFormat("es-CL", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(timestamp);
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remaining = Math.floor(seconds % 60);
  return `${minutes}:${remaining.toString().padStart(2, "0")}`;
}

export function TakeLibrary({
  takes,
  onRename,
  onEdit,
  editDisabled=false,
  onDownload,
  onDownloadWav,
  onDelete,
}: TakeLibraryProps) {
  const [pending,setPending]=useState<string|null>(null);
  const [deleting,setDeleting]=useState(false);
  if (takes.length === 0) return null;

  return (
    <section className="take-library" aria-label="Tomas grabadas">
      <div className="take-library-heading">
        <div>
          <p className="eyebrow">TOMAS</p>
          <strong>{takes.length} guardada{takes.length === 1 ? "" : "s"} en este dispositivo</strong>
        </div>
        <span className="chip">Local</span>
      </div>

      <div className="take-list">
        {takes.map((take, index) => (
          <article className="take-card take-card-library" key={take.id}>
            <div className="take-meta">
              <span className="take-number">#{takes.length - index}</span>
              <input
                className="take-name-input"
                value={take.name}
                onChange={(event) => onRename(take.id, event.target.value)}
                aria-label={`Nombre de ${take.name}`}
              />
              <small>{formatTakeTime(take.createdAt)}</small>
            </div>

            <div className="take-preview">
              <div
                className="waveform"
                role="img"
                aria-label={`Forma de onda de ${take.name}`}
              >
                {take.peaks.map((peak, peakIndex) => (
                  <span
                    className="waveform-bar"
                    key={peakIndex}
                    style={{ height: `${Math.max(8, peak * 100)}%` }}
                  />
                ))}
              </div>
              <div className="take-preview-footer">
                <audio controls preload="metadata" src={take.url} />
                <span>{formatDuration(take.duration)}</span>
              </div>
            </div>

            {take.quality&&<details className="creative-assist"><summary>Diagnóstico de toma directa · {take.quality.status==="usable"?"Niveles adecuados":take.quality.status==="review"?"Revisar":"Señal insuficiente"}</summary><small>Pico {take.quality.peakDb.toFixed(1)} dBFS · RMS activo {take.quality.activeRmsDb===null?"No medible":take.quality.activeRmsDb.toFixed(1)+" dBFS"} · Actividad energética {take.quality.activePercent.toFixed(0)}%</small><p className="quality-note">Inicio de baja energía: {take.quality.leadingQuietSeconds.toFixed(2)} s · Final de baja energía: {take.quality.trailingQuietSeconds.toFixed(2)} s{take.quality.levelSpreadDb!==null?" · Variación de nivel activo: "+take.quality.levelSpreadDb.toFixed(1)+" dB":""}.</p>{take.quality.nearClipSamples>0&&<p>Posibles picos saturados: {take.quality.nearClipSamples} muestras cercanas al límite. Revisa la entrada.</p>}{take.quality.invalidSamples>0&&<p>Se detectaron muestras inválidas antes de exportar.</p>}<small>Indicadores técnicos, no una nota artística. Se conserva el audio y no se recortan silencios ni respiraciones.</small></details>}
            <div className="take-actions">
              <button className="ghost-button" disabled={editDisabled || take.duration<=0} onClick={()=>onEdit(take.id)}>Editar</button>
              <button
                className="primary-button"
                onClick={() => onDownloadWav(take)}
              >
                WAV
              </button>
              <button
                className="ghost-button"
                onClick={() => onDownload(take)}
              >
                Original
              </button>
              <button
                className="ghost-button danger-button"
                disabled={deleting}
                onClick={() => setPending(take.id)}
                aria-label={`Eliminar ${take.name}`}
              >
                Eliminar
              </button>
            </div>
            {pending===take.id&&<div className="take-delete-confirm" role="group" aria-label="Confirmar eliminación de toma"><p>¿Eliminar esta toma del almacenamiento local? Las copias descargadas no se borran.</p><div className="editor-actions"><button className="ghost-button" disabled={deleting} onClick={()=>setPending(null)}>Cancelar eliminación</button><button className="ghost-button danger-button" disabled={deleting} onClick={async()=>{setDeleting(true);try{await onDelete(take.id);setPending(null);}finally{setDeleting(false);}}}>{deleting?"Eliminando…":"Confirmar eliminación"}</button></div></div>}
          </article>
        ))}
      </div>
    </section>
  );
}
