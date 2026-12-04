# ZK Music — motor PCM integrado

La interfaz usa captura PCM mediante AudioWorklet y exportación WAV de 24 bits como ruta principal. Se puede elegir mezcla estéreo, voz procesada estéreo o entrada directa mono (sin efectos de ZK; puede incluir procesamiento del dispositivo). El beat permanece audible sin incluirse en las tomas de voz. Se conserva la biblioteca IndexedDB y se mantienen las tomas antiguas. El cierre automático a los 180 segundos conserva la toma. La atenuación de picos de muestra se aplica antes de exportar; no es masterización ni true peak. No se graban ambas pistas simultáneamente. Se requiere HTTPS o localhost.

Pruebas: `npm install`, `npm run check`, `npm run build`. Pendiente: validación real en navegadores, audio y latencia, pistas simultáneas, timeline, corrección tonal, masterización. No se promete compatibilidad sin pruebas.


El medidor y la calibración usan la entrada previa al gate. La forma de onda de nuevas tomas se calcula directamente del PCM. La detección tonal usa Worker con fallback síncrono. Preferencias validadas; monitor desactivado al iniciar para evitar feedback.

Pruebas de integración: `npm run build`, `npx playwright install chromium`, `npm run test:browser`. Chromium usa micrófono simulado para verificar grabación en los tres modos, formato WAV, audio no vacío y restauración tras recargar. Esto no sustituye pruebas con micrófonos físicos ni escucha de calidad.
