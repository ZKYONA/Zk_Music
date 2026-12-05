# Release readiness

A green build is necessary, not sufficient for professional audio release.

## Automated release gate

- TypeScript and all DSP/data unit tests
- Dependency audit (high/critical gate; report and committed lockfile retained)
- Recording/WAV export network-request regression test
- Production build
- Chromium recording with simulated microphone (all capture modes)
- WAV format and nonempty samples, edit, mix, local persistence
- Project backup round trip, session recovery, deliberate deletion
- Sequencer and timeline
- Offline startup and worker assets
- Compact viewport smoke test
- Firefox and WebKit synthetic beat, offline render, WAV download and project restoration (no physical microphone test)
- Publish the built artifact only after all checks pass

## Manual release gate (not completed by CI)

1. Windows Chrome/Edge: record dry, processed and mix with a physical microphone. Verify clipping meter, device removal, repeated stop/start, latency and monitoring with headphones.
2. Firefox/Safari and Android/iOS browsers: permissions, actual recording, foreground/background, offline loading, recovery, export.
3. Audio listening: vocal correction at several pitches, sibilants, transients, artifacts, latency, beat alignment.
4. Mastering: compare LUFS/inter-sample peak estimates against a calibrated reference meter; verify clipping and dynamic response.
5. Storage pressure: fill local quota, interrupt during recording and save, verify original remains downloadable and recovery is clearly described.
6. Accessibility: keyboard focus, screen reader, touch targets, contrast and narrow layout.
7. Security: review dependency update policy, vulnerabilities, hosted HTTPS and content security policy, no network upload.

## Known limits

Not a certified DAW; pitch correction lacks formant preservation. PWA is not an EXE/APK. Recovery snapshot is debounced and browser-local, not a durable backup. No unsupported claim of universal browser compatibility.

Storage compatibility: new IndexedDB writes store audio as ArrayBuffer records, while reads accept older Blob records. Named project and recovery writes are serialized. Browser storage quota and eviction remain possible; external backups are required.

Capture recovery also handles a failed stop message, physical device-ended events, and failed encoder workers. Large PCM buffers above 48 MiB use the synchronous encoder to avoid a duplicate worker input allocation; this can briefly block the interface. The browser test injects a failed worker postMessage and verifies a downloadable WAV.

Portable backups use ZKMIX002 with per-track SHA-256 integrity checks. Legacy ZKMIX001 remains readable without integrity verification. Checksums detect accidental corruption of audio; they are not digital signatures or proof of authenticity. Hashing reads one audio blob at a time.

The initial package-lock.json is recovered byte-for-byte from the successful CI run 47549027079. Reported SHA-256: `47a4e2c05e5b2b06c9c40b3127e9ff1f83782877a63006725b5f45d32bf22837`. CI now requires npm ci. Registry integrity hashes are checked by npm; the same versions are installed on subsequent builds.

Windows standalone distribution gate: package official x64 Node runtime with license and version/hash, then run Chromium recording and studio tests against the exact packaged server. A passing Windows run verifies software behavior with a simulated mic, not real hardware. The executable included is Node, not a signed native ZK Music installer.

Windows CI exposed an intermittent installation readiness failure while the separate offline navigation test passed. Registration starts immediately; the installation panel rechecks active control and actual cached shell/module rather than relying on one event. Browser failures retain diagnostic registration/cache state. No claim of offline readiness before verification.

Closing the mixer with dirty tracks now flushes a recovery snapshot before unmounting, even before the debounce. If a prior unresolved recovery exists, saving an unrelated named project preserves it; closing dirty work is blocked until saving or resolving that recovery. Explicitly replacing the current project clears only its own recovery. Failed recovery reads no longer permit an automatic overwrite. Browser regression exercises immediate close and unrelated project save. Recovery remains single-slot per origin and browser-local; abrupt process termination and concurrent tabs are not guaranteed safe.

Loopback server host validation uses its bound listener port rather than per-request socket state. Added request/header timeout limits and repeated static asset request checks with explicit HTTP status diagnostics. These changes do not relax the exact host allowlist.
