# ZK Music

Local-first music studio for recording, vocal processing, non-destructive editing, mixing and mastering in the browser. No account or cloud backend is required.

## Features

- PCM AudioWorklet recording: stereo mix, processed stereo vocal, or direct mono input; WAV 24-bit export.
- Input calibration, noise gate, EQ, compressor, vocal character, reverb and delay; microphone can be explicitly released.
- Real-time pitch detection in a Worker; experimental scale-aware pitch correction with intensity, retune and humanization controls.
- Non-destructive take editor with trim, fades, gain, peak normalization and preview.
- Up to 32 tracks: synchronized live pre-master playback, draggable clips, trim, split, gain, stereo balance, mute/solo and offline WAV render at 48 kHz.
- Local mastering presets with gated K-weighted loudness estimate and sample peak ceiling.
- IndexedDB take/project library, portable .zkmix backups, and a separate debounced recovery snapshot.
- Responsive interface; no new runtime dependencies beyond React.
- Installable web app manifest, generated offline asset cache and local production workflow.

## Development (Node 22)

```bash
npm ci
npm run dev
npm run check
npm run build
npx playwright install chromium firefox webkit
npm run test:browser
npm run test:compat
```

Use localhost or HTTPS for microphone capture and AudioWorklets. Browser tests use a simulated microphone. The production build is in dist/.

## Limits and status

This is a developing studio, not a certified professional DAW. Capture is limited to 180 seconds per take; mixing to 32 tracks, 5 minutes and bounded PCM memory. Live preview uses separate pre-master gain staging. Pitch correction is experimental and lacks formant preservation; mastering uses a non-certified LUFS and oversampled peak estimate, not AI. Physical microphone tests, perceptual audio evaluation, cross-browser validation and native installers remain necessary. See [roadmap](docs/ROADMAP.md) and [audio implementation notes](docs/PCM_ENGINE_PHASE_1.md).

Copyright (c) 2026 ZK Music. All rights reserved.

## Install and offline use

Serve the production build over HTTPS or localhost. Compatible browsers can install the web app using their install/add-to-home-screen menu. The service worker is intended to cache the application assets (not microphone audio or project files); offline navigation remains subject to passing the release smoke test. After installation, projects remain in IndexedDB. Export .zkmix backups. This is a PWA, not a signed native Windows or Android installer.

## Quality gate

A passing CI build publishes the exact tested `dist/` artifact. Failed browser runs preserve Playwright diagnostics. Do not deploy an unverified branch as a production release. Local recovery is best effort; export .zkmix files before important changes. Browser storage is not a permanent backup.

Beat Lab supports synthesized drums, bass and a polyphonic piano roll with editable `.zkbeat` pattern backups. The mixer supports individually aligned pre-fader WAV stems; the editor includes noise-profile spectral reduction.

The installation panel reports service-worker control and network status, provides browser install instructions, and warns about waiting updates without forcing an active session to reload. PWA installation does not produce a signed EXE or APK.

## Local portable distribution

After a successful CI run, download the local studio artifact, extract all files and run `Iniciar ZK Music.cmd` on Windows (requires Node.js 22+, no npm install). Open `http://127.0.0.1:4173/`. On macOS/Linux run `node scripts/serve-studio.mjs`. Server binds only to loopback and serves enumerated build files with a restrictive CSP. All browser CI tests use this server. This is a portable web package, not a native executable or signed installer. Keep the same origin and back up .zkmix projects.

## Windows x64 standalone portable package

The Windows CI job downloads the tested web build, bundles the official Node 22.23.5 x64 runtime and its license, then runs the Chromium browser suite against that packaged runtime before publishing it. If the job succeeds, download the `zk-music-windows-x64-*` artifact and extract it. No separately installed Node.js is needed; a compatible browser is still required. This is not a native DAW executable or signed installer. The Linux/macOS portable package still requires Node.

## Studio navigation

The menu opens actual recording, take library, mixer, Beat Lab, saved projects, vocal processing and performance sections, including mobile layout. Browser CI captures the real desktop menu, mixer and mobile screen as an interface artifact after successful checks. No rendered mockup is used.

## Sakura Studio theme

Character-free Japanese garden artwork (original local SVG, cherry blossoms, mountain, lake, temple, red bridge), violet dark panels, color-coded timeline clips and functional quick navigation. The illustration is decorative; controls remain live and responsive. Art is included in the offline asset cache, with no external network requirement.

The Sakura mixer desk provides a compact arrangement overview and per-track vertical gain fader, pan, mute/solo, live sample peak meter and direct navigation to the detailed clip/FX editor. It reflects actual project data; waveforms are shown only when recorded peak data is available. Changes use the same project history and persistence as the detailed editor.

Recording transport and capture mode are now placed first, with the take library beside recording and the non-destructive editor in a full-width workspace. The main recording action is tested to be visible in the desktop viewport.

## ZK Creative local assistants

Take Editor includes adaptive vocal enhancement with signal analysis, high-pass, bounded expansion/compression, compensation and measured report. It is deterministic DSP, not neural enhancement; use isolated voice. Beat Lab provides reproducible, scale-based procedural suggestions for trap, reggaeton, drill and lo-fi with editable drums, bass and polyphonic harmony. Originals remain unchanged.

## ZK AI — optional local language model

The songwriter works offline with original phrase templates, rhyme endings and editable TXT export. For real language-model generation/rewrite, install Ollama separately and download one supported local model (e.g. `ollama pull qwen2.5:3b`). Start Ollama, then run `Iniciar ZK Music con IA.cmd` or `node scripts/serve-studio.mjs --enable-local-ai`. Enable the model checkbox in ZK AI. The server forwards bounded text only to 127.0.0.1:11434, fixed generate endpoint; no audio, API keys, remote endpoint or automatic model downloads. The model is not bundled; performance and privacy depend on local Ollama configuration and hardware. Static hosting supports the basic assistant only. Unit tests use a stub provider; real-model quality must be evaluated separately.

## Recorded instruments

15 unchanged, attributed MP3 recordings are bundled: 5 piano, 4 acoustic guitar, 3 flute, 3 harp. Beat Lab selects nearest recorded pitch, plays layered samples with note envelopes and deterministic velocity/timing humanization. Genre suggestions choose complementary layers; instruments, layer balance and humanization survive .zkbeat export. MIDI exports corresponding approximate GM programs and a separate layer channel; humanization and actual recorded timbre are rendered in WAV, not MIDI. No sample download is required at runtime. See public/instruments/CREDITS.txt for source licenses. A compact sampler is not a full velocity-layer acoustic library; real listening tests remain needed.

Song arrangement mode: up to eight editable sections and 32 bars, with intro/verse/chorus/bridge/outro, shared WAV and MIDI bar score, changes in instrumentation, transition fills and non-looping final fade. The default arrangement is 32 bars. It reuses the selected notes and instrument layers rather than generating entirely new harmonic progressions per section. Loop mode remains unchanged; arrangements survive .zkbeat backup.

Recorded drums: select legacy synthesis, sampled TR-808 or acoustic Virtuosity Drums (kick/snare/closed hat, plus 808 clap). Nine CC0 files bundled unchanged, two alternating kick and hat recordings in acoustic kit, independent per-drum level and existing humanization. The producer suggests acoustic for lo-fi, 808 for other urban genres. Kit and levels persist in .zkbeat; MIDI uses approximate GM percussion and velocity levels. See instrument credits. Sound quality still needs physical listening tests.

## ZK Music MCP (experimental)
Local stdio server using handshake versions through 2025-11-25. Configure a compatible MCP host with the portable runtime node.exe and absolute path to scripts/zk-mcp.mjs. The three tools describe the studio, generate patterns with the same Beat Lab engine, and validate/save custom patterns. Outputs are confined to MCP-Exports and imported manually in Beat Lab. No access to browser storage, mic, audio recordings, arbitrary file paths, or shell. The host supplies its own AI/account; no bundled model or subscription bypass. Newer stateless MCP-only clients are not yet supported. See MCP-Configuracion.txt in portable package.

## Expanded arrangement capacity
The UI, project backup, Smart Mix, playback, rendering and MCP share the 32-track ceiling. Audio files and decoded PCM each retain a separate 128 MiB budget and a five-minute project limit; 32 simultaneous long clips are not guaranteed. Imports exceeding available track slots are rejected atomically rather than truncated.

## Dual PRO recording
The optional Dual PRO capture mode records direct mono and processed stereo vocal through a single two-input PCM AudioWorklet with three internal channels. It exports two separate 24-bit WAVs with equal frame counts and saves both in one IndexedDB transaction. Direct input may already include hardware/browser processing; the processed chain can introduce latency, so matching capture clocks does not imply phase alignment. The beat remains monitoring-only. Memory bounds are calculated from the actual device sample rate, up to 180 seconds per take. No microphone access is exposed to MCP.

## Group mixing
Assign clips to vocals, backing, drums, bass or instruments. Group gain and mute are linear controls shared by live transport and offline export, persisted in project backups. Individual faders remain independent; pre-fader stems ignore groups. This is not yet summed nonlinear bus processing or send effects. Group settings are separate from track-edit undo history.

## Live mix analysis
Optional 32-band logarithmic stereo spectrum, sample peaks, RMS and inter-channel correlation read from the real monitoring graph before its protective compressor. FFT magnitude is not calibrated band energy; this is not the rendered master, true peak or LUFS measurement. Disable analysis display to skip UI sampling.

## Parametric track EQ
Three bell bands with individually adjustable 20 Hz–20 kHz centers, ±12 dB gain and Q 0.2–12, plus high-pass filter. Draggable response graph calculated from actual filter coefficients at 48 kHz. Live and offline DSP use the same coefficient generator; stop playback to edit. Existing fixed-band settings retain their original centers and Q. All parameters survive portable project backups.

## Live MIDI entry
The virtual piano captures one bar at the selected tempo, quantized to sixteenth notes, from mouse, keyboard or Web MIDI note-on input. Overdubs keep existing notes; velocities 1–127 persist in .zkbeat and affect WAV and MIDI export. Edit velocities in selected-step mode. Note lengths remain global and the clock is a browser performance timer, not latency-compensated hardware MIDI. No audible count-in or metronome in this mode yet.

## Vocal note editor (experimental)
Analyze isolated monophonic recordings up to three minutes, identify confidence-gated note regions, select notes on the piano-style graph, and apply manual corrections within ±300 cents or round detected pitches to the nearest semitone. Processing preserves frame count and leaves unselected regions untouched at the pitch stage. The original recording is never overwritten. Granular shifting does not preserve formants; listen before saving. Not suitable for polyphonic music or a substitute for Melodyne-class editing.

Vocal note suggestions now respect a selected root and chromatic, major, minor or pentatonic scale. Correction strength and confidence threshold are adjustable; manual edits remain available. This adjusts each region's pitch without individually flattening its internal contour.

## Guided workspace
Switch between the full professional workflow and a persistent guided mode. Guided mode offers real navigation to Beat Lab, Dual PRO preparation, recorded takes and the mixer. Quick mixer actions perform a non-destructive volume-only balance and render a balanced master preview, followed by explicit download. No recording starts automatically. Advanced modules remain accessible; the guide does not hide them. Recording beats and Beat Lab are distinct: export/import an instrumental WAV to use it in the vocal recorder.

## Direct instrumental handoff
In the mixer, choose **Usar mezcla como instrumental** to render the audible tracks without master processing, save the editable project, and transfer the WAV into the recording engine at the project tempo. Dual PRO is prepared; the user explicitly starts recording. Reopen the saved project to add the new vocal. The backing remains in memory for the recording session; the saved project is persistent. No automatic sample-accurate vocal alignment is claimed.

## Expanded acoustic and electric instrument library
Four additional recorded instruments: electric guitar, violin, saxophone and trumpet. Each contains four actual recordings mapped to MIDI roots, with instrument-specific attack and release, layered playback, export to WAV, approximate General MIDI instrument mapping, and local offline use. The source recordings have CC BY 3.0 distribution attribution in public/instruments/CREDITS.txt. These are sparse, single-dynamic multisamples, not full multi-velocity or legato orchestral libraries. Concurrent sample loads share a cached promise; failed loads can retry.

## Expressive note duration
Each melody note can have its own gate length (0.25–16 sixteenth-note steps, with 0.05-step UI resolution). The keyboard and Web MIDI note-off events measure held duration during one-bar recording. Unreleased notes are finalized when capture stops; the existing duration default is kept for notes without an override. WAV synthesis/sample envelopes and MIDI export use the same note gate. Retriggering in MIDI truncates overlapping same-pitch notes; sampled release tails may overlap in WAV. Preview audition is still independent of key-hold length. Patterns retain optional duration data, and removing notes clears their associated overrides.

## Independent melodic phrases
Select any of the first 16 bars in Beat Lab. Bars without an override repeat the principal phrase; editing another bar creates its own note, velocity and duration data. Copy the previous bar or restore the principal phrase. WAV and MIDI share the same bar score. Instruments and global melody parameters remain shared. Arrangement density rules still apply; bars beyond 16 use the principal phrase. Live recording currently targets the selected bar. Backups use compact JSON when variations exist to stay within existing file-size limits.

## AI Producer (optional local Ollama)
In Beat Lab describe an original track and request a structured production plan. The local model proposes genre, mood, root, tempo, recorded instruments, percussion, humanization and arrangement; review and explicitly apply to an editable pattern. Notes are generated by the existing procedural composer, not a neural audio generator. The endpoint accepts only validated text and fixed enumerations, requires the same local origin and explicit server opt-in, and shares one generation lock with lyrics. Real Ollama generation requires a locally installed supported model; automated tests use a simulated provider.

## Auto Producer from voice (experimental)
In an empty mixer, upload an isolated sung vocal of 0.25–60 seconds (32 MiB source), select genre, mood, BPM, correction amount and optional key. The worker analyzes stable sung notes, estimates a key from duration-weighted pitch classes, selects compatible diatonic chords per bar, synthesizes a recorded-instrument beat, corrects pitch and processes vocal dynamics. The mixer automatically balances, adds light vocal ambience, masters and saves an editable two-track project. No lyrics transcription, semantic lyric matching, automatic free-tempo synchronization, formant preservation or commercial-quality guarantee. The original file is unchanged. The user selects BPM and should review the preview.

## Automatic production modes
The empty mixer supports one to three separate vocal files with per-vocal roles (lead/duet or backing) and start offsets, a generated instrumental alone, or vocals over a supplied stereo backing. The shared tonal estimate uses pitched regions placed on the timeline, then processes each vocal independently. Existing backing requires manual key and BPM; it is not rhythmically altered. Instrumental-only uses a diatonic progression with genre-dependent percussion and samples. Each mode saves an editable project and renders a mastered WAV preview locally. Max 60 seconds on the common timeline, 32 MiB/file and 64 MiB source total; no automatic speaker separation, lyrics analysis, free-tempo alignment or neural singing synthesis. Use authorized audio.

## Integrated songwriter and automatic arrangement
The automatic producer shares genre, mood and BPM with a lyric workspace. Offline phrase and suffix-rhyme suggestions are editable; optional Ollama provides original lyric drafts/revisions through the existing text-only endpoint. Lyrics persist in named projects, recovery and .zkmix export. Instrumental-only production can vary percussion, layers and density through intro, verse, chorus and outro. The structure is procedural; the system does not yet sing, interpret lyric semantics into a composition or align syllables to beats.

## Voice-first timing and rap delivery
For a generated backing only, optional vocal rhythm analysis extracts energy attacks from the first vocal, searches a regular eighth-note grid around the chosen genre tempo, and accepts an estimated BPM and non-negative grid phase only if the grid fit passes a conservative threshold. Otherwise it keeps the chosen BPM. The voice itself is not stretched, and other vocal offsets are unchanged. Rap/chanteo mode uses punch dynamics, limits pitch correction to confident sustained regions (chromatic, maximum 35%), and uses an explicitly selected or fallback instrumental key rather than inferring harmony from speech pitch. This is a heuristic, not a phoneme alignment or free-tempo warping engine; grid confidence is not a probability of musical correctness.

Automatic production also supports three mastering targets: dynamic (-16 LUFS), balanced (-14 LUFS), and intense (-11 LUFS). Actual measured output may be quieter due to the peak ceiling; the report shows estimated achieved loudness rather than claiming the target was reached.

## Automatic vocal finishing
The automatic producer optionally attenuates high-band sibilance using linked envelope-based dynamic filtering, reduces instrumental level by 0–6 dB in response to vocal energy at each source's timeline offset, and creates a separate stereo double from the first lead vocal using two modulated short delays. The double is an effect on the original performance, not independently sung harmony. The backing gain is baked into a new audio copy, not live sidechain routing; moving or muting vocal tracks later does not recalculate it. Source files remain unchanged. Peak reduction is reported as measured processor gain, not a quality score.

## Longer automatic productions
Automatic production accepts up to 180 seconds on the timeline, 64 MiB per source, 96 MiB total source files, and a 128 MiB decoded track budget (including stereo backing and optional stereo double). A full three-minute mono lead plus stereo instrumental fits the budget. Multiple long vocals/doubles may exceed it and are rejected before rendering. Worker timeouts are extended for long projects; pitch analysis retains its existing note-region cap. The limits are for track PCM, not total browser heap usage. Hardware performance still varies.

Long instrumental arrangements now revisit verse and chorus, include a reduced-density bridge and longer intro/outro sections. The automatic producer can also use stored vocal takes directly (select a dry or vocal-only recording) without downloading a file. The original library take is retained; users can remove a source before production.

## Optional phrase microtiming
With a confident estimated grid and generated accompaniment, the first vocal can be gently shifted toward nearby eighth-note boundaries. Activity regions separated by at least 160 ms are moved as intact PCM (up to 45 ms, with edge fades), not resampled. Far-off-grid attacks, tight gaps, continuous passages and low-confidence rhythm are left alone. Default is off; the project reports the number of adjusted phrases and maximum shift. It does not identify syllables or correct large tempo drift. Original audio files and stored takes remain unchanged.

Automatic accompaniment now uses compact chord inversions to reduce abrupt register jumps while retaining root-based bass, plus genre-specific syncopation and sparse arpeggiated chord patterns. These are deterministic composition rules, not generative neural audio.

## Diatonic vocal harmony
An optional upper or lower third follows the selected/estimated major or minor scale on confident sustained vocal regions, using period-aligned granular shifting and silent gaps. It creates a separate mono backing track from the first lead vocal, not an independently generated singer. The harmony is disabled for rap delivery. It uses the scale, not an imported backing's chord transcription, and does not preserve formants. The extra track counts toward the 128 MiB PCM budget.

## Local mix instructions
The mixer offers a small deterministic Spanish command interpreter for role-specific volume, vocal reverb, vocal presence and bass EQ. It previews exact per-track changes, applies them in one track-history operation, marks the master preview stale and supports undo. Unsupported commands are rejected; a baked instrumental is not treated as a separate bass track. No model, external API or audio rewriting is used.

## Windows desktop beta
The dedicated Windows desktop workflow packages the existing studio as a standalone Electron application. Extract all files and launch `ZK Music PRO.exe`; no browser or separate console is required. Electron 45.6.1 official Windows binary is SHA-256 checked. The embedded local server binds only to 127.0.0.1:4183 and is owned by the application process. The renderer is sandboxed with no Node integration and permissions restricted to microphone access. The app has its own persistent profile (browser projects require manual .zkmix export/import). Optional local Ollama is enabled through the application menu. The beta is unsigned and still uses the existing browser audio engine internally; it is not an ASIO/VST3-native DAW. The Windows workflow tests the actual packaged executable before upload.

## One-click microphone-to-song workflow
Choose genre, mood and rap/melodic delivery in Graba y crea, click Grabar y crear canción, then Detener y crear canción. The original mono PCM recording is retained in the take library. A single-use request opens the mixer and produces a new arrangement, pitch correction, de-essing, backing ducking and balanced master automatically. A partial or very short capture is kept rather than auto-produced. The beat is rendered after recording, not in real time; no automatic playback starts. The desktop smoke test exercises the actual EXE with a simulated microphone and this full workflow.

## Production-first interface
The quick producer occupies a dedicated first-screen panel with genre, mood, delivery, initial tempo, live input-level display and the recording/stop action in the same location. The detailed recording controls and existing modules remain accessible. The master audio player is shown directly within the automatic result panel. Status and errors are visible near the production workspace. The level display is driven by microphone metrics; the decorative bar envelope is not an audio waveform.

## Japanese neon desktop dashboard
The approved Japanese concept is recreated in actual React and CSS, with a local Fuji, torii, pagoda and sakura vector illustration. It is not a screenshot overlay. The central circular record button, segmented live mic meter, audio input selector and genre/style/voice controls use the recorder's real state. The adjacent quick beat panel renders a new instrumental at the chosen tempo, key and duration, saving an editable project with master preview. The mixer and finished-song player are placed together before detailed controls. Decorative graphics do not represent fake track or CPU data. The original reference mockup is inspirational rather than pixel-identical.

Japan Neon validation: browser preferences and offline tests now target the actual ZK Music PRO heading and check the new artwork from the offline cache. Electron displays a desktop-specific label rather than offering PWA installation. The executable smoke test additionally verifies a real WAV download header and reopens the automatically saved project after reloading the renderer. Two screenshots capture the home and produced-song views.

## Editable automatic beat stems
Opt-in PRO split mode renders the generated drums, bass, and melodic instruments in separate stereo tracks, preserving the same random event timing and shared peak normalization as a combined beat. The mixer applies one common initial instrumental gain based on summed RMS, so separate tracks do not get individually normalized. Vocal ducking is applied equally to each part. All stems share the timeline and have independent group, gain, EQ and effects. A capacity check falls back to the combined stereo instrumental when the 128 MiB decoded track budget is exceeded; imported music is not source-separated. Melody and chord layers remain grouped into one stem. The original microphone take remains in the library.

## Master quality review
The master now uses a bounded, stereo-linked 5 ms look-ahead peak envelope only when the requested loudness would otherwise exceed the estimated peak ceiling. Presets permit at most 1/2/4 dB of local reduction (dynamic/balanced/loud), followed by a fresh interpolated peak check and conservative global guard. The review reports target and achieved integrated loudness, estimated true peak and maximum limiter attenuation; short, silent or peak-constrained output is explicitly flagged. It is a technical review, not an artistic score, and the original source tracks are unchanged.

## Latin urban palettes
Four additional original rule-based styles are available throughout the dashboard, voice producer, sequencer, songwriting assistant and optional Ollama producer: classic reggaeton (92 BPM), dembow (112), Latin trap (142), and urban guitar fusion (102). Each uses distinct percussion and accompaniment patterns and a signature recorded-instrument palette retained across moods. Urban guitar fusion is a 4/4 hybrid, not a faithful corrido or regional Mexican genre emulator. These are starting points for original songs, not artist cloning or validated regional production standards.

## Natural vocal tuning experiment
The offline note corrector now tries pitch-synchronous overlap-add on sufficiently periodic regions, with correlation-aligned marks, unchanged source grain sample spacing, shared stereo timing and boundary crossfades. Weak or short regions use the previous granular correction. This is intended to reduce timbre shift compared with direct resampling; it is not a certified formant-preserving algorithm or a neural voice model. Both automatic production and manual note editing use the shared corrector. Tests check pitch movement, stereo linkage, rejection of noise and preservation of unedited samples. Real vocal listening remains required.

## Hit Lab: compare real mix variants
A saved project up to 180 seconds can render three sequential master/mix alternatives: balanced (current balance), urban impact (moderately emphasized bass/drums), and natural (reduced bass and existing vocal ambience). Source blobs, clips, timing, and original project are preserved. A single audition player optionally attenuates louder renders to the quietest measurable integrated loudness; actual WAVs are not modified by playback volume. The selected variant is saved as a new project ID with editable tracks, not overwritten onto the original. Comparisons are cleared when the source arrangement or settings change. This is technical comparison, not prediction of commercial success or automatic composition of new songs.

## Composition Lab
Optional comparison mode generates three different arrangements from the same source idea or isolated vocal, using the same seed, genre, tempo and inferred/manual key: classic, melodic and rhythmic. Their chord progression preferences, note patterns, articulation and percussion differ; strong vocal note evidence still drives chord selection. Up to 30 seconds, generated backing only. Candidate projects stay in memory and only the selected version is saved, with original takes preserved. Previews are loudness-matched when measurable. This is rule-based composition, not commercial-hit prediction or generative neural audio.

## ZK Signature
Optional device-local preference counting learns only explicit saved choices from Composition Lab and Hit Lab. Recommendations require at least two selections and a unique leader. The dashboard can apply the recommended composition and master preset to new quick productions only with a separate session opt-in; other manual parameters are unchanged. The mix recommendation selects its master preset, not all the Hit Lab track adjustments. No audio or lyrics are stored by Signature, and its counts can be reset. This is transparent preference learning, not model training.

## Auto Improve
Default-on, optional bounded technical quality pass on single automatic productions. If a measurable master is more than 1 LU below the selected target and peak-limited, an additional render tries gentle compression on up to four uncompressed rhythm stems (or instrumental tracks if no rhythm stems are available). Accept only when the same target gap improves by at least 0.5 LU, estimated peak remains below -0.99 dBTP, crest factor loses no more than 2 dB, and additional limiter reduction is at most 0.75 dB. Otherwise keep the original render and track settings. Source audio and existing compressors remain intact. The extra pass is limited to 120 seconds, skipped for Composition Lab, and failures are reported without losing the original production. This is a technical acceptance gate, not automatic artistic judgment.

## Expressive recorded instruments
The existing recorded-note sample banks now support instrument-specific velocity curves, softer attack and release shaping, and a velocity-dependent blended lowpass (full velocity retains the raw spectrum). Quick vocal/beat production assigns individual note velocities and durations according to accent, chord position, mood and spacing. The piano audition uses matching expression parameters with Web Audio filtering; preview and render filters are not sample-identical. Custom samples retain their spectrum and linear velocity response. These are modeled dynamics from existing samples, not new multi-velocity recordings or physical-model instruments. Tests measure brightness differences, validate note metadata and preserve the stem reconstruction contract.

## Genre-aware bass articulation
New generated patterns carry an optional bassStyle (808, sub, or pluck). The synthesized bass uses distinct envelopes, harmonic profiles and accent velocities, with note lengths bounded by the next attack, swing and the bar boundary. MIDI export uses the same nominal bass gate and accent; it does not reproduce the synthesized timbre or render humanization. Existing patterns without bassStyle retain their original sound and MIDI duration. Bass still follows the selected harmonic roots in automatic vocal production. These are modeled synth profiles, not recorded bass articulations.

## Voiced-only offline correction
An additional local periodicity gate checks proposed pitch edits in 20 ms blocks at the expected note period. Sufficiently sustained, correlated segments are corrected; uncertain, silent and aperiodic segments retain their original PCM in the tuning stage. Crossfades remain local to the accepted spans. Automatic production now counts edits that actually received a correction rather than all proposed edits. This is conservative signal analysis, not phoneme recognition, guaranteed formant preservation, or a change to real-time autotune/harmony. Subsequent vocal cleanup can still affect unvoiced audio. Tests use synthetic tones and noise; real speech and singing require listening tests.

## Reference Match
Compare local audio with the current rendered mix using selectable start times and up to 30 seconds per excerpt. Reports approximate integrated LUFS, sample peak, crest factor, stereo correlation and side energy, plus five FFT-based relative spectral-energy bands. The reference stays in memory, is not uploaded or added to the project, and no audio or EQ is copied. Recommendations are descriptive and require listening to equivalent sections. Mono/stereo sources up to five minutes, reference file up to 64 MiB, decoded PCM limit 128 MiB. The analyzer runs in a worker and does not modify the mix.

## Auto EQ Match
Optional, preview-only reference correction on saved masterized projects up to 120 seconds. Requires comparable active excerpts at least two seconds long. Uses up to ±1.5 dB broad parametric bells on audible instrument-group tracks without customized EQ, leaving voices, bass/drums stems and original source files untouched. Re-renders the full session and compares the same excerpt. Accepts only when spectral distance improves by at least 1 percentage point and 8%, full-song and excerpt LUFS stay within 1 LU of the original, peak remains at or below -0.99 estimated dBTP, and crest-factor/limiter/stereo guards pass. The candidate can be auditioned with full-song loudness-matched playback, discarded, or explicitly saved as a separate editable project. No artistic quality claim; compare equivalent sections and listen before choosing.

## Neural Composer (optional local symbolic generation)
The existing Ollama producer can now request four bars of actual symbolic note events, rather than just choosing a genre and tempo. The local model supplies diatonic degrees, sixteenth-note positions, lengths and velocities. Both server and client validate bounds, polyphony, duplicates, bar lengths and variation before applying. The engine maps to editable MIDI pitches and uses a tonic-pedal bass with the selected genre's rhythm and instrument sounds. The existing four-bar pattern can be auditioned, edited and exported as MIDI or WAV. Requires an installed supported Ollama model and local AI mode; failures never silently replace the existing pattern. This is text-model symbolic composition, not neural waveform generation, not a full song model, and not automatic vocal-conditioned composition. Automated endpoint/browser tests use mock model responses; real model compatibility, musical quality and speed require separate testing on the user's PC.

## Flow Intelligence
Optional, default-on adaptation in voice-first automatic production. A 20 ms RMS activity map from the pre-cleanup, timeline-aligned isolated voice sources (up to three) detects occupied sections and quiet gaps. The arranger softens secondary melody notes during dense activity, removes selected offbeat hats and can add one response hat per bar after a phrase with a clear pause. It retains primary drum hits, bass, tempo, pitch content and the source vocal. The production report lists actual changes. It is not a syllable recognizer or semantic speech model, may mistake background noise for vocal activity, and is skipped when using an imported backing or instrumental-only mode. Tests cover synthetic activity, offsets, silence and arrangement preservation.

## Neural Voice (experimental optional local bridge)
The take editor can preview and save an independent denoised mono take of 0.25–30 seconds. Uses FFmpeg's recurrent arnndn filter with 55% mix. The executable and model are NOT bundled. Install a trusted FFmpeg build with arnndn and a compatible licensed RNNoise model, then set absolute paths in environment variables ZK_FFMPEG and ZK_RNNOISE_MODEL before launching the desktop EXE or local server. Only trusted local files should be configured. No shell, HTTP-supplied paths, remote audio service, or automatic downloads. The endpoint is disabled without configuration, enforces same-origin requests, one job, 30 s and bounded output/timeout. The bridge uses one-frame latency compensation and preserves duration; real FFmpeg/model compatibility and singing quality are not yet validated. The model is intended for speech denoising and can affect singing, so audition before saving. Existing DSP and recordings remain available. API tests use an injected fake processor, not an actual model.

## Integrated Neural Voice
The default Neural Voice engine now uses the pinned @shiguredo/rnnoise-wasm 2025.1.5 package with embedded model weights in a dedicated worker. It runs locally without FFmpeg, external downloads at runtime, or a paid API. The previous external FFmpeg option remains available. The worker uses 480-sample frames, 16-bit PCM scaling, one-frame delay compensation and 55% wet mix; full wrapper and upstream licenses are distributed under /licenses/. The local CSP allows WebAssembly compilation only, not general JavaScript unsafe-eval. RNNoise is primarily speech denoising, and real singing quality requires auditioning. Package integrity is cross-checked against existing lockfiles, then enforced by npm ci.

## Sustained Instrument Articulation
Flute, violin, saxophone and trumpet can sustain longer than their original sample when the engine identifies an energetic, phase-compatible region after the attack. The renderer repeats only the matched sustain with a stereo-linked crossfade and retains the velocity-dependent envelope and release. Short notes retain their original sample; decaying, noisy or unsuitable recordings fall back to normal playback. Piano, guitar, harp and custom samples are never looped by this method. No extra sound assets or dependencies. This is modeled sustain, not new recorded articulations or multi-velocity recordings. Piano preview still uses ordinary one-shot samples; the exported audio uses the sustain engine. Synthetic tests check continuity, stereo balance, rejection and rendering; audible quality with the bundled instrument recordings needs evaluation.

## Instrument Legato
Optional, persisted legato articulation in Beat Lab. New automatic non-rhythmic arrangements and AI-generated symbolic scores enable it. Only monophonic in-bar phrases with distinct pitches up to seven semitones apart and near-connected note gates qualify. For sampled flute, violin, saxophone and trumpet the envelope shortens the outgoing release, bridges up to 25 ms of a gap and softens the continuation attack timing. Polyphonic bars, isolated notes, repeated notes, large leaps, pauses, plucked/custom samples and legacy patterns without the flag keep independent envelopes. This is modeled articulation, not recorded interval transitions, pitch glides or actual multi-velocity samples; MIDI exports retain the original note events and the piano audition remains one-shot. Listening tests remain necessary.

## Personal multisample banks and round robin
The personal sampler accepts up to 12 independent recordings per instrument bank, selected from the existing 16-sample local library. Import each isolated note with its real root and optional recorded velocity label (40/80/120). The engine selects the closest pitch root, then closest dynamic layer, and cycles deterministically among recordings at that root/layer. Both rendered beats and virtual-piano audition use the selection algorithm. Existing single-sample patterns remain compatible; the .zkbeat stores sample IDs only, so retain the source files and import with identical root/velocity metadata on another PC. New sample IDs include the optional velocity label; unlabeled IDs retain their previous hash. This supports real user-supplied multilayer recordings, but no new factory velocity layers are bundled in this release. Do not mix unrelated instruments in a bank. Audio remains local.

## Factory multilayer instruments
The piano and acoustic steel guitar now use a lightweight subset of Meta Open Sound (CC0 1.0): 24 upright piano recordings (six roots × four genuine velocity layers) and 18 guitar recordings (six roots × three genuine layers). The pinned upstream revision and per-file Git blob hashes are in factoryBanks.json. npm run build and npm run dev verify/download the exact OGG assets at build time, then package them for offline playback; users of the packaged application need no network. Build failure on missing/corrupt samples is deliberate. A shared gain per instrument bank preserves recorded dynamics; the modeled soft-note filter is bypassed for these banks. Selection uses nearest root and nearest representative velocity, not the original SFZ crossfade/string model. The old source samples are retained but editable piano/guitar patterns re-render with the new factory timbres; saved WAVs remain unchanged. Other factory instruments remain single-velocity. No claim of recorded round-robin takes for these two banks. Real listening tests still required.

## Neural Composer PRO (16-bar arrangement)
Opt-in song mode requests two distinct four-bar symbolic motifs from the installed local Ollama model, in one scale, with four bass-root degrees for each. The local engine expands them into a 16-bar arrangement (intro 2, verse 4, chorus 4, bridge 2, chorus 2, outro 2), creates a simple sparse bridge and tonic ending, and applies existing section-level percussion and layer changes. All 16 melody and bass bars can be edited and saved in .zkbeat; MIDI and PCM share the same bar score. Legacy four-bar and ordinary configuration modes remain available. The bass progression is not a generated polyphonic chord track. This is a short structured song sketch (approximately 19–64 seconds depending on tempo), not full-length neural audio or voice-conditioned composition. Requires Ollama and a supported model; real inference time and musical quality remain unvalidated. The automated tests use generated fixtures/mocked model responses.

## Harmonic Intelligence
Neural Composer PRO now derives a separate diatonic triad accompaniment from its generated bass degrees. A deterministic dynamic-programming voice-leading search chooses compact inversions across all 16 bars, with a small penalty for exact lead unisons. The original lead and bass notes remain unchanged. Default is a quiet synthesized soft pad, with optional factory piano or steel guitar. Beat Lab exposes independent instrument, volume, per-bar triad note editing and silence. Intro/verse/bridge/outro use one sustained chord attack; chorus uses two. PCM uses the existing instruments stem and MIDI uses a separate channel/track. Chords persist in .zkbeat, and older patterns without harmony are unchanged. This is deterministic diatonic voice leading, not a learned harmony model, automatic reharmonization after edits, recorded ensemble performance or a separate audio stem. Real musical quality requires listening.

## Voice-first Harmonic Intelligence
The automatic producer now defaults to global diatonic chord planning, independently of the optional vocal third/harmony track. It measures duration-weighted pitch-class evidence of stable vocal notes (confidence >=0.85), uses dynamic programming over seven scale-degree triads across the complete timeline, and prefers style progressions in weak/no-evidence bars. If global continuity sacrifices more than one percentage point of supported-note chord-tone overlap, it falls back to best local matches. Existing voice-leading, rhythmic voicings, Flow adaptation and mix/master stages remain intact. Rap uses a genre/style progression rather than unreliable pitch. The report counts supported bars, fallback bars, chord changes and estimated chord-tone overlap (not a musical quality or pitch-accuracy score). Optional toggle in both recording and automatic production; imported backing is unchanged. No new external models or downloads. Tests use synthetic pitch regions; musical listening and live microphone validation remain necessary.

## Protected Neural Voice in automatic production
The quick-record and automatic vocal producer now offer an opt-in integrated RNNoise stage before tuning, using 25% wet for melodic voice and 45% for rap. Pitch, timing and activity analysis use the pre-denoising take. Each mono take must be <=30 seconds and contain sufficiently contrasted quiet and active windows. The candidate must reduce measured quiet-window energy by at least 1 dB, preserve aggregate active RMS within 1.5 dB, each active window within 3 dB, and waveform similarity >=0.96. Otherwise the original aligned PCM is used for the existing DSP chain. A missing model, inadequate evidence or longer take does not block production. Reports count accepted and skipped/rejected voices. These are conservative acoustic proxies, not an SNR measurement or perceptual timbre guarantee; speech-oriented RNNoise may alter breath, tails or singing. Disabled by default pending real vocal listening tests. No external API or setup required.

## Vocal FX Intelligence
Automatic production defaults to editable vocal FX plans instead of fixed presets. The worker measures 20 ms activity and a bounded highest-energy excerpt (up to 4 s) of each cleaned mono voice. Conservative band-energy rules choose small EQ cuts or presence boosts, avoid adding another highpass after the existing enhancer, and only add a gentle compressor for high-crest loud peaks. Genre, mood, delivery, tempo and activity choose a short room, wet level, tempo-synced delay and subtle urban rap saturation. Quiet/unmeasurable sources receive no wet effects. User may disable the feature to restore previous fixed settings. Tracks retain editable EQ/FX/compressor metadata; original and processed audio blobs are not rewritten by this stage. Live/offline processing uses the existing shared track DSP. Effects remain clip-bounded; no new reverb tail extension, section automation or neural FX model. These acoustic heuristics are not a perceptual quality guarantee. Tests use synthetic tones and browser production fixtures; real vocal listening remains necessary.

## Adaptive vocal space
Vocal FX Intelligence now enables optional wet-return ducking on analyzed lead vocals (80% maximum for rap, 60% for melodic voice). The shared live/offline effects processor uses a stereo-linked peak envelope, 8 ms attack and 120 ms release, reducing delay and reverb returns while voice activity is high and restoring them during pauses. Dry-path gains remain unchanged; the effect does not extend beyond clip boundaries or perform semantic phrase recognition. The control is editable per track, validated on project import and defaults to zero for legacy/manual presets. Offline rendering uses bounded 1024-frame detector chunks. Tests cover wet suppression/recovery, in-place processing, block equivalence and legacy compatibility. Listening tests on actual singing and rap remain necessary.

## Phrase echo
The shared live/offline FX processor now supports an editable single-repeat phrase echo. A stereo-linked causal envelope requires at least 120 ms of activity, then a quiet interval of at least 60 ms; it reveals only a short delayed portion near the phrase ending with a low-pass filtered, bounded send. The next onset suppresses it with a fast envelope. There is no feedback loop, word recognition, chorus detection, or extension past the clip boundary. It uses the existing tempo-synced delay time and an independent gain. Automatic Vocal FX chooses mild settings for analyzed lead vocals with pauses, excluding dense/dry profiles and backing vocals. Legacy projects and manually selected presets default to zero. Portable projects preserve the setting. Tests cover dry transparency while active, onset suppression, short-noise rejection, stereo and streaming equivalence. Real vocal listening tests remain necessary.

## Auto Producer ULTRA — technical composition recommendation
Composition Lab evaluates its three <=30 second alternatives against the same master target and duration. The deterministic penalty uses absolute LUFS target gap, 0.55 times limiter reduction, and (only with comparable supported/fallback bar counts and valid voice evidence across all candidates) 0.04 times missing chord-tone overlap percentage. Unsafe estimated peaks, non-finite metrics, silence and excessive limiting are excluded. At least two eligible candidates and a 0.35 penalty margin are required; otherwise manual listening remains the default. An opt-in automatic save setting exists in the main producer and quick-record controls. Automatic selections do not train Signature preference counts. Manual auditions and saving remain available on near ties. This is a technical heuristic, not an artistic rating or trained preference model. Full-song comparison remains capped at 30 seconds to control memory and latency.

## Hit Lab technical mix recommendation
The three existing mix profiles now receive a conservative technical comparison against their own mastering target (-14/-11/-16 LUFS for balanced/club/natural). Absolute loudness is not rewarded. A candidate is excluded for invalid measurements, peak above -0.99 estimated dBTP, limiting above 4 dB, a target miss over 2 LU, or crest-factor loss over 3 dB versus the balanced render. Remaining profiles are ranked by target deviation, limiting, and modest crest-factor loss penalty. Near ties and fewer than two eligible candidates produce no recommendation. The panel shows reasons and allows explicitly saving the recommendation as a separate project; the original and manual choices remain available. Crest factor is a coarse dynamics proxy, not a musical quality rating. No automatic publication or claim of hit prediction. Tests use controlled metric fixtures.

## Auto Mix Select
Optional in quick production and the automatic producer, for renders up to 60 seconds. After the existing Auto Improve step, it tries up to two instrumental balance alternatives (urban and natural), sequentially, using the same master target and arrangement. Voice and backing-vocal tracks are not modified by the candidate planner. It accepts only a measurable reduction in target deviation/limiting penalty, with safe estimated true peak, bounded limiter increase and crest-factor loss, and matching durations. Failed trials or insignificant improvement retain the initial render. Only the selected mix is saved; use Hit Lab for manual loudness-matched A/B/C audition and separate copies. Disabled by default, not combined with three-composition mode to bound processing. This is an engineering heuristic, not an artistic or commercial-quality rating. Unit tests use simulated render metrics.

## Composition review safeguards
Composition Lab additionally rejects candidates more than 2 LU from the common target, or with crest-factor loss greater than 3 dB relative to the classic composition. The remaining score includes a modest penalty for crest loss beyond 1 dB. Durations and style IDs must be valid; malformed harmonic evidence is ignored. The comparison stays capped at 30 seconds. The UI displays crest factor and exclusion reasons. Excluded renders can still be auditioned and explicitly selected by the user; they cannot win the automatic recommendation. This is a technical heuristic, not a musical quality score.

## Resilient composition comparison
The three-style comparison now renders sequentially and retains successful candidates if an individual style fails. Partial comparisons cannot auto-select: the user can audition and save the available versions, or discard them. If every render fails, no project is created. When all candidates have comparable vocal harmonic evidence, an otherwise leading technical candidate is not automatically recommended if its chord-tone overlap is more than five percentage points below another technically eligible candidate. This remains an acoustic/music-theory proxy, not a judgment of musical taste. No additional rendering or dependencies.

## Robust automatic selection
Composition review now checks eight alternative weight combinations for limiting, crest loss and comparable vocal chord overlap. In addition to the original technical gates and nominal score margin, the same winner must retain a 0.15-point advantage over every eligible alternative under all combinations; otherwise audition is required. Composition Lab displays comparable harmonic coverage. Automatic instrumental mix selection also requires positive improvement across four weighting scenarios; if two accepted alternatives are separated by less than 0.2 nominal points, the initial mix remains and Hit Lab can be used manually. These are explicit heuristics, not probabilities or measures of artistic quality. Existing source audio, master targets, duration limits and manual selection remain unchanged.
