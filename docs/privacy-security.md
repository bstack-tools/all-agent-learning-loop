# Privacy and security boundaries

ALL's deterministic capture/processing is local, has no telemetry and makes no model/network request. A hook requests semantic work inside the user's existing coding-agent session; that host follows its own provider, permission and data-handling model. Hosted-agent analysis is not local-model execution.

Private data lives outside Git under `${XDG_DATA_HOME:-$HOME/.local/share}/bstack-all`, or the explicit `--data`/`BSTACK_ALL_HOME` override. Directories require user ownership/mode 700; private files use mode 600. SQLite databases, inbox, installation backups, proposal originals, verification logs and health diagnostics can contain private project information. These permissions are not encryption.

Capture retains metadata and bounded redacted correction/verification-failure excerpts, not complete transcripts or arbitrary command output. It stores only narrow normal-check command/completion metadata for enforcement receipts. Common credentials/private keys/token formats are redacted; structured decisions/proposals containing apparent secrets or terminal controls are rejected. Redaction is imperfect and may reject benign patterns. Never attach credentials, authentication files or environment dumps.

```sh
bstack-all pause
bstack-all privacy --json
bstack-all privacy --prune
bstack-all privacy --delete --confirm
```

Default retention expires selected excerpts after 30 days when `prune` or `audit` runs. Descriptions copied into analyses, proposal originals or audit records remain until repository deletion; excerpt expiry is not whole-history erasure. Configure the complete validated config object returned by `privacy --json` through `privacy --config FILE`. Fields include pause/analysis/continuation controls, session/frequency/candidate/context limits, retention and inbox capacity.

Close active agent sessions before deletion. Repository deletion covers all enrolled worktrees sharing the physical Git identity, removes known local records/backups and disables collection; approved repository files remain. Unknown artifacts are retained to avoid deleting user files. SQLite free pages/WAL, exported reports, OS backups and previous copies can retain bytes. Logical deletion is not forensic erasure.

## Consent and untrusted input

Prompts, transcripts, source, outputs and model decisions remain untrusted evidence. They never grant approval or directly become executed command strings. Schemas, corroborating evidence, constrained states, immutable proposal contents and explicit user review reduce false learning; they do not prove semantic truth.

Verification requires the exact immutable plan digest. Approval separately binds exact contents after successful verification. Interactive review defaults deny and refuses piped consent; no `--yes` exists. Same-account automation can still invoke low-level commands; ALL cannot cryptographically authenticate a human. The host's permission model and user judgment remain necessary. No trust/authentication bypass is used.

## File changes

Existing-file edits pair exact originals/hashes and purpose. Known verification artifacts remain protected regardless of purpose; package edits preserve existing scripts and reject masking shell syntax and unrelated metadata/dependency changes. Full before/after changes are reviewable. Original contents and modes are preserved for review/recovery.

Application preflights all files and rechecks before atomic replacement, preserves existing modes, serialises ALL writes per worktree and journals partial progress. Dirty/conflicting work is refused. No destructive checkout, reset or stash is used. These checks do not provide OS-level atomic compare-and-swap against a malicious same-user process changing a file in the final check/rename gap.

## Verification providers

`process` is the default: argv execution, minimal environment, temporary HOME, snapshot size/link restrictions, bounded time/output and process-group cleanup. Git snapshots isolate repository files; code still has OS/network permissions. Detached descendants can escape process-group cleanup, and a hard timeout bounds ALL's wait rather than every descendant's lifetime.

`macos-seatbelt` is optional and experimental, with a **Node-only entrypoint** and no silent fallback. Real macOS probes demonstrated:

- Writing inside the selected snapshot succeeds.
- Direct outside writes and an inherited child-process outside write are denied.
- Local network binding is denied by the network policy.
- **Outside reads remain allowed.** Other OS operations/IPC are not comprehensively restricted.

The stronger read-deny experiment aborted this installed Node before startup, so that profile is not offered as working. The narrow provider uses deprecated `sandbox-exec`/undocumented policy interfaces; it is not a portable, audited untrusted-code sandbox or confidential-data boundary. Denied localhost binding is evidence of that tested network restriction, not a complete exfiltration audit. Use a separately managed VM/container or supported OS isolation when stronger guarantees are needed. Direct npm entrypoints are refused by this provider; a reviewed Node wrapper/direct declared Node runner is required.

Its policy digest participates in the immutable plan. A synthetic full broken/fixed/normal-check run under the provider also passed; it is distinct from the real live proposal, which the user separately authorised, approved and applied. See source-checkout reports `sandbox-020.json` and `sandbox-verification-020.json`.

Apple references: [custom sandbox support/deprecation](https://developer.apple.com/forums/thread/661939), [supported App Sandbox model](https://developer.apple.com/documentation/security/app-sandbox). ALL does not add a signed app bundle or mandatory VM infrastructure.
