# ZK Music roadmap

## Phase 0 — Foundation
- [x] React + TypeScript shell
- [x] Responsive desktop/mobile UI
- [x] Local microphone capture
- [x] Local beat import/playback
- [x] Real-time EQ + compression chain
- [x] Low / Medium / High / Mobile profiles
- [x] Local take preview and export
- [x] Automated build validation

## Phase 1 — Recording quality
- [x] Timeline playback, move, trim and split clips (initial)
- [x] Take waveform previews
- Low-latency take alignment
- [x] WAV/PCM recording path
- [x] WAV export from recorded takes
- [x] Input device selector
- [x] Beat volume and metronome
- [x] Recording peak/clipping meter
- [x] Local studio preferences
- [x] Undo/redo for track arrangement (24 steps, session-local)
- [x] Local take persistence via IndexedDB
- [x] Local multi-take library
- Vocal comping

## Phase 2 — Vocal intelligence
- [x] Real-time pitch detection
- [x] Manual key/scale targeting
- [x] Experimental pitch correction engine (formants and listening tests pending)
- Key detection
- [x] Noise and room analysis
- [x] De-esser, gate, limiter, reverb and delay
- Smart vocal presets based on measurable audio features

## Phase 3 — Production
- [x] Eight-track mixer and synchronized playback
- [x] Multiple local projects and portable .zkmix backups
- [x] Non-destructive take editing
- Piano roll
- [x] 16-step synthesized drum and bass sequencer (Beat Lab)
- Sampler
- [x] Initial synthesized drums and monophonic bass; further instruments pending
- MIDI
- Tempo map
- Stem handling

## Phase 4 — Mastering
- [x] Gated loudness estimation at 48 kHz
- [x] Initial 4× interpolated peak estimate and offline gain ceiling (reference certification pending)
- Reference-track comparison
- [x] Local mastering presets (not AI or certified true peak)
- Export WAV / FLAC / MP3 where supported

## Phase 5 — Desktop/mobile product
- [x] Initial installable PWA manifest and offline asset caching (native installers pending)
- Tauri desktop shell
- Signed Windows builds
- Android/iOS prototype
- Crash reporting with privacy controls
- Updater

## Phase 6 — Optional cloud
Cloud remains optional until product traction justifies infrastructure cost.

- Accounts
- Preset sync
- Project backup
- Collaboration
- Sponsor delivery
- Remote AI only for tasks that cannot be done locally
