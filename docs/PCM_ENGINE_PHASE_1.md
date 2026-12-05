# ZK Music — motor PCM integrado

La interfaz usa captura PCM mediante AudioWorklet y exportación WAV de 24 bits como ruta principal. Se puede elegir mezcla estéreo, voz procesada estéreo o entrada directa mono (sin efectos de ZK; puede incluir procesamiento del dispositivo). El beat permanece audible sin incluirse en las tomas de voz. Se conserva la biblioteca IndexedDB y se mantienen las tomas antiguas. El cierre automático a los 180 segundos conserva la toma. La atenuación de picos de muestra se aplica antes de exportar; no es masterización ni true peak. No se graban ambas pistas simultáneamente. Se requiere HTTPS o localhost.

Pruebas: `npm install`, `npm run check`, `npm run build`. Pendiente: validación real en navegadores, audio y latencia, pistas simultáneas, timeline, corrección tonal, masterización. No se promete compatibilidad sin pruebas.


El medidor y la calibración usan la entrada previa al gate. La forma de onda de nuevas tomas se calcula directamente del PCM. La detección tonal usa Worker con fallback síncrono. Preferencias validadas; monitor desactivado al iniciar para evitar feedback.

Pruebas de integración: `npm run build`, `npx playwright install chromium`, `npm run test:browser`. Chromium usa micrófono simulado para verificar grabación en los tres modos, formato WAV, audio no vacío y restauración tras recargar. Esto no sustituye pruebas con micrófonos físicos ni escucha de calidad.

## Editor y corrección tonal experimental
Editor no destructivo: recorte, fades, ganancia, normalización por pico, preview y guardado de copia WAV. Procesamiento en Worker. La corrección tonal usa YIN, objetivo de escala, ratio ajustado y línea de retardo de dos ventanas en AudioWorklet; no conserva formantes y puede introducir artefactos/latencia. Desactivada por defecto. Si dejan de llegar estimaciones, el ratio vuelve a 1. La captura directa evita estos efectos. Se requieren pruebas perceptuales antes de declararla profesional.

Mezcla offline: hasta 8 tomas o archivos, ganancia, balance estéreo, desplazamiento, mute y solo, preview y copia WAV a 48 kHz. Se puede guardar y restaurar un proyecto local nombrado (un borrador por navegador), incluyendo blobs, ganancias, pan, mute, solo y offsets. Guardado explícito; la exportación no destruye el arreglo. No incluye alineación automática ni reproducción multipista en vivo.

Master local opcional en el mezclador: sonoridad K-weighted con bloques de 400 ms y gating absoluto/relativo a 48 kHz mono/estéreo; compresión enlazada y ajuste de ganancia con techo de muestra -1 dBFS. Objetivos -16/-14/-11 LUFS, no garantizados si el pico limita. No es un medidor certificado ni true peak ni IA. Pruebas sintéticas, falta comparación con medidor de referencia y escucha.

Transporte multipista: fuentes Web Audio sincronizadas por reloj común, play/pause/stop/seek, ganancia, balance y mute/solo en vivo; preescucha pre-master con margen de seguridad. Clips desplazables con ratón/táctil/teclado y ajuste opcional a 0,1 s. No es reproducción del master offline exacta.

Biblioteca local de varios proyectos y archivo portable .zkmix: cabecera versionada, metadatos JSON y blobs de audio originales. Importación valida tamaño, offsets, formato y metadatos; no modifica un proyecto existente hasta guardarlo. El borrador anterior sigue accesible.

Clips con recorte inicial/final no destructivo, división en cursor y forma de onda en los clips importados o añadidos desde tomas. El transporte y el render usan los mismos límites de origen. Los proyectos locales y .zkmix conservan los recortes y las formas de onda.

Mejora vocal: de-esser dinámico por banda alrededor de 6,5 kHz, con ataque/release y detección de proporción de energía. Raw desactivado; Clean/Flagship activan reducción moderada/fuerte. Si falla AudioWorklet se conserva EQ estática original. No es eliminación de ruido espectral ni separación de fuentes.

El master incorpora estimación de picos entre muestras por interpolación sinc con ventana, 16 taps y 4×; ajusta ganancia a un techo estimado -1 dBTP. No equivale a certificación ITU ni a limitación true-peak en vivo; falta validación contra medidor de referencia.

Recuperación: una instantánea separada de la sesión de mezcla con cambios, guardada tras 700 ms de inactividad, sin sobrescribir proyectos nombrados. Recuperación como copia sin guardar. No garantiza recuperar cambios hechos inmediatamente antes de un cierre forzado, ni sustituye exportar respaldos .zkmix. El navegador puede borrar IndexedDB.

Finalización robusta de captura: si el procesador o el contexto falla después de entregar bloques válidos, se conserva una toma parcial etiquetada. La codificación WAV y el cálculo de forma de onda se realizan en Worker; si falla, se conserva el PCM para codificar localmente en el hilo principal. No recupera una grabación ante cierre total del navegador.

Fundidos por clip de 0 a 5 s, no destructivos: envolvente lineal compartida por render offline y transporte en vivo (incluido seek). Si se superponen, se acortan proporcionalmente. Dividir conserva los fundidos exteriores y elimina los interiores; no preserva una automatización compleja a través del corte. Los proyectos y .zkmix conservan los valores; las versiones anteriores se leen con fundidos cero.

Limpieza espectral offline en el editor: muestra de ruido de 0,2–3 s, sustracción espectral mediante FFT y ventanas sqrt-Hann con overlap-add, reducción configurable hasta 24 dB, ganancia enlazada estéreo. El perfil se toma de la grabación original y la limpieza solo modifica la selección exportada. Límite 180 s/64 MiB PCM. Necesita una muestra sin voz/música; puede producir artefactos con ruido no estacionario. No es IA ni eliminación de reverberación. Pruebas sintéticas y de exportación, falta escucha real.

Exportación Stem WAV individual: clip recortado y con fundidos, mono o estéreo a 48 kHz/24 bits, con silencio antes y después para alinearlo desde cero a la longitud del proyecto. Es pre-fader: ignora volumen, panorámica, mute/solo y master. No separa fuentes de una mezcla ya combinada. Exportar una pista a la vez limita memoria.

Beat Lab piano roll: 16 pasos, tres octavas C3–B5, hasta cuatro notas por paso, duración 1/2/4 pasos, volumen y tres timbres sintetizados (teclas, pluck, suave). El resultado es PCM estéreo generado localmente e importable al mezclador. No es un sampler ni emulación de piano acústico. El proyecto guarda el WAV resultante, no el patrón editable del secuenciador.

Los patrones de Beat Lab pueden exportarse e importarse como .zkbeat (JSON versionado), con batería, bajo, notas polifónicas y parámetros de síntesis. Validación y límite de 64 KiB. El WAV del proyecto no incluye el patrón; guarda el .zkbeat por separado para editarlo más tarde.

Armonía offline experimental: transposición granular con dos ventanas, intervalos fijos de ±12 semitonos, mezcla seca/procesada y doblaje con retardo modulado. Conserva número de muestras, mono/estéreo y original. No preserva formantes ni genera armonías diatónicas automáticas. Se aplica tras limpieza espectral y antes de fundidos/ganancia final. Límite 180 s / 64 MiB. Pruebas sintéticas de frecuencia y exportación; escuchar voces reales antes de uso profesional.

Exportación MIDI tipo 1 desde Beat Lab: tempo, 4/4, 480 PPQ, pistas separadas para batería GM, bajo y melodía, swing, duración y retrigger de notas. No incluye audio ni replica exactamente los timbres del sintetizador; .zkbeat conserva los parámetros originales.

Editor: lectura directa de WAV RIFF PCM 8/16/24/32 bits y float32 mono/estéreo, con validación de chunks, longitud y memoria. Evita resampling del navegador para estos formatos; otros formatos conservan fallback de decodeAudioData. El procesamiento de armonía recorta PCM sin normalización intermedia.

EQ por pista: tres bandas de campana fijas (150 Hz, 1 kHz, 6 kHz, ±12 dB) y pasa-altos opcional 40–250 Hz. Coeficientes biquad compartidos por render offline y escucha IIR en vivo; no se aplica al stem pre-EQ. El ajuste se conserva en proyectos y backups. Cambios de EQ requieren detener reproducción. Al buscar dentro de un clip, los filtros reinician estado; puede existir una breve diferencia transitoria respecto al render desde cero.

Organización de pistas: renombrar, duplicar y mover arriba/abajo con historial; la copia conserva recortes, EQ y audio, usa nuevo identificador y no hereda solo. Divisiones y duplicaciones respetan límites de ocho pistas y 128 MiB de archivos. Guardar copia crea otro proyecto con identificador nuevo, sin sobrescribir el original.

Compresor por pista: detector de pico estéreo enlazado, umbral -60 a 0 dBFS, ratio 1–20, ataque 1–100 ms, liberación 20–500 ms y makeup 0–12 dB. Un módulo JS compartido entre AudioWorklet de preescucha y Worker de render. Sin lookahead ni garantía de limitación de picos; estado reiniciado al buscar. No se aplica a stems pre-EQ. Se conservan ajustes en proyectos y respaldos.

Mezcla y stems comparten longitud de exportación a 48 kHz: se conserva la cola de silencio de pistas silenciadas o excluidas por solo. Un frame adicional cubre redondeo. Se rechaza audio cuya longitud decodificada excede la línea de tiempo calculada. Los proyectos completamente silenciados siguen mostrando un error en lugar de exportar un archivo vacío.

Automatización de ganancia por clip: 2–32 puntos, posiciones relativas 0–100%, amplitud 0–150%, interpolación lineal, después de compresión y antes del fader. Worker offline y Web Audio programan la misma envolvente. Al recortar, la curva se ajusta proporcionalmente a la duración del clip; al dividir, se conserva cada segmento correspondiente. Los stems permanecen pre-automatización. Ajustes persistentes en proyectos y .zkmix.

Medición individual post-fader/post-pan: dos analizadores por pista, ventana de 1024 muestras, actualización aproximada de 10 Hz, pico de muestra máximo L/R. No es un medidor true-peak ni un peak-hold; puede no observar transientes entre lecturas. La señal puede superar 0 dBFS en procesamiento flotante antes del compresor de seguridad de la preescucha. El medidor se reinicia al detener.
