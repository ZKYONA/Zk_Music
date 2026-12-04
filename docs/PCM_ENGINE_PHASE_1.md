# ZK Music — actualización experimental del motor (fase 1)

Módulos adicionales sin dependencias nuevas. No reemplazan AudioEngine.ts ni modifican la interfaz existente. La integración con el motor y las pruebas de navegador siguen pendientes.

## Integración conceptual

Conservar un nodo de salida vocal independiente del instrumental. Conectar el recorder a ese nodo, nunca al master si se desean pistas separadas. Para edición no destructiva conservar la voz seca. Activar el contexto desde el botón de grabación. Usar una variable de sesión que impida pulsaciones duplicadas y restaurar controles en finally.

```ts
import { recordPcm, type Capture } from './zk-next/recorder';
import { wavBlob, mixTracks, type PcmTake } from './zk-next/pcm';

let capture: Capture | undefined;
let starting = false;
async function start(ctx: AudioContext, vocalTap: AudioNode) {
  if (capture || starting) return;
  starting = true;
  try {
    await ctx.resume();
    const current = await recordPcm(ctx, vocalTap, {channels: 1, maxSeconds: 180});
    capture = current;
    void current.result.then(take => {
      // Guardar take en el estado de proyecto o en IndexedDB.
    }).catch(console.error).finally(() => {
      if (capture === current) capture = undefined;
      // Restaurar estado de interfaz.
    });
  } finally {
    starting = false;
  }
}
async function stop() {
  const current = capture;
  if (current) await current.stop();
}
function exportMix(vocal: PcmTake, beat: AudioBuffer, offsetFrames = 0) {
  const backing = {sampleRate: beat.sampleRate,
    channels: Array.from({length: Math.min(2, beat.numberOfChannels)},
      (_,i) => beat.getChannelData(i))};
  const mix = mixTracks([
    {take: backing, gainDb: -4},
    {take: vocal, gainDb: 0, offsetFrames}
  ], -1);
  return wavBlob(mix.take);
}
```

El desplazamiento debe calcularse desde el transporte real del motor; aún no incluye compensación de latencia de micrófono ni sincronización automática. El AudioWorklet manda bloques PCM transferibles. Límite predeterminado 180 segundos, configurable hasta 300 segundos con límite adicional de 128 MiB; la concatenación aumenta temporalmente el uso de RAM. Para sesiones largas, implementar streaming a almacenamiento local. Requiere HTTPS o localhost y navegador compatible.

El mezclador offline atenúa picos de muestra sin aumentar señales silenciosas. No es un limitador true-peak, un compresor ni una masterización LUFS. No incluye corrección tonal ni FLAC. WAV de 24 bits no aumenta la resolución física del micrófono. No añade dithering.

## Pruebas reproducibles

Desde la raíz del repositorio, después de npm install:

```sh
npx tsc --noEmit --strict --target ES2022 --module ESNext --moduleResolution bundler --lib ES2022,DOM src/audio/zk-next/recorder.ts src/audio/zk-next/pcm.ts src/audio/zk-next/vite-url.d.ts
npx tsc --strict --target ES2022 --module ESNext --outDir build src/audio/zk-next/pcm.ts
node --test tests/pcm.test.mjs
node --check src/audio/zk-next/pcm.worklet.js
```

Las seis pruebas unitarias del módulo original pasaron antes de subirlo. Se adaptó el test a ESM porque el proyecto usa type: module; verificar nuevamente en el repositorio. Antes de integrar: comprobar build, Chrome/Firefox/Safari, micrófonos mono y estéreo, desconexión del dispositivo, stop repetido, grabación al límite, latencia, alineación del beat, consumo de memoria y sonido exportado.
