# ZK Music — motor PCM integrado

La interfaz usa captura PCM mediante AudioWorklet y exportación WAV de 24 bits como ruta principal. Se puede elegir mezcla o voz procesada sola mientras se escucha el beat. Se conserva la biblioteca IndexedDB y se mantienen las tomas antiguas. El cierre automático a los 180 segundos conserva la toma. La atenuación de picos de muestra se aplica antes de exportar; no es masterización ni true peak. No se graban ambas pistas simultáneamente. Se requiere HTTPS o localhost.

Pruebas: `npm install`, `npm run check`, `npm run build`. Pendiente: validación real en navegadores, audio y latencia, pistas simultáneas, timeline, corrección tonal, masterización. No se promete compatibilidad sin pruebas.

