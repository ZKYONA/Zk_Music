# Security policy

ZK Music is being designed as a local-first audio application.

## Current security principles

- Core recording and effects do not require a remote server.
- Microphone access is requested only after an explicit user action.
- No audio is uploaded by the current MVP.
- Secrets, API keys and private service credentials must never be committed.
- Remote advertisements, AI providers and cloud sync must be isolated from the audio engine before those features are introduced.

## Reporting

Do not publish exploitable security issues in a public issue. Contact the repository owner privately until a dedicated security reporting channel is configured.

## Automated checks and limitations

CI audits the installed production and development dependency graph at the high/critical threshold before distributing the build. It retains the exact generated npm lockfile and audit report for inspection. Advisory databases do not guarantee absence of vulnerabilities. The exact dependency lockfile is committed; CI uses npm ci exclusively and verifies that the lockfile remains unchanged. A browser regression test checks that the recording and WAV download path makes no external HTTP requests or HTTP uploads in the test environment. This is not a comprehensive security or privacy audit.

The portable local server accepts only loopback host headers, GET/HEAD and enumerated distribution files. It uses a restrictive CSP and microphone-only Permissions-Policy. Browser CI tests exercise this server, but deployment on another host requires equivalent headers and HTTPS. This is not a complete penetration test.

Optional local lyric generation is disabled by default. When explicitly enabled, only same-origin POST JSON to /api/lyrics is permitted, with exact model/style/task allowlists, body/output bounds, fixed loopback Ollama URL, redirect rejection, a timeout and one active request. There is no audio upload route. The local Ollama process is independently installed and configured; its behavior is outside ZK Music's control. The ordinary recording/export path remains local.
