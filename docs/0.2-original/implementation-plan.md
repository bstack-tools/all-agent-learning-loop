# Implementation and acceptance plan

Research date: 2026-11-15. Empty independent workspace; Node 24.13.0; installed Claude Code 2.1.325 and Codex 0.163.0. No pre-existing configuration or work was modified during research.

1. Research: inspect pinned public source, official hook contracts and installed CLIs. Record overlap and compatibility rather than assume novelty.
2. Core: strict schemas, local SQLite with migrations/WAL, physical Git-common-directory identity, explicit worktree enrolment, evidence-linked incidents, constrained lifecycle and merge audit. Acceptance: malformed, concurrent and isolated-workspace tests.
3. Manual loop: submit evidence-backed semantic decisions; produce reviewable proposals; run the same safeguard against broken and corrected isolated snapshots, plus a control for unrelated behaviour. Acceptance: an ineffective historical test is rejected.
4. Capture: narrowly merge project hook registrations and local skills, preserve unrelated configuration, fail-open capture with bounded disk queue. Acceptance: idempotent install/remove and replay of each supported payload.
5. Automatic analysis: bounded Stop continuation and prompt/start fallback, leases/backoff/session caps, no network/model in capture. Semantic judgments remain supplied by the host agent; no keyword classifier is labelled semantic analysis.
6. Outcomes: scoped retrieval, explicit recurrence evidence, human approval, compare-and-swap application, retention, pause, doctor, audit and consolidation. No invented recurrence denominator.
7. Evaluate: 14 deterministic scenarios, three full lifecycle demos; separate software/replay/host/live/longitudinal results; measured hook startup/capture latency.
8. Release: reproducible npm tarball install, unified verify, critical architecture/security review, evidence-based acceptance table and remaining limitations.

## Decisions

- One TypeScript package, no service or UI database server. Node's built-in SQLite avoids native dependency builds and provides atomic relations. Minimum Node 24.13; SQLite API remains experimental on this version.
- Sensitive state belongs under the user's local data directory, never in the repository. Repository identity hashes canonical Git common directory, so worktrees share history; distinct clones stay isolated even if remotes match. Non-Git identity hashes canonical full path.
- Enrol each worktree deliberately. Proposals and automatic candidate analysis bind to worktree identity to avoid mixing active branches. Verified references can be retrieved across worktrees only when safeguard files match.
- Use native project hook config plus project skills; packaging an entire upstream plugin is unnecessary. Don't modify agent instruction files by default.
- Trust is retained at the host and human review boundaries. A Git snapshot is file isolation, not a security sandbox. Verification execution requires an explicit digest approval and never runs from a hook.
- Initial automated application creates new safeguard files only. Existing test changes, CI, dependencies and architectural edits remain manual review tasks; never weaken existing checks.
- No independent VS Code extension until native capture and host semantics have been verified. Integrated terminal and official agent extensions are the initial interface.
