# bstack ALL 0.1.0 delivery report

Status: implemented early release candidate, **not production-ready**. This document separates runtime implementation from replay, installed-host and real application evidence. Research, build and verification date: 2026-11-15 (Asia/Singapore client date).

## Built product

A strict TypeScript/Node package with `bstack all` CLI, native project adapters, local SQLite lifecycle store and independent transactional inbox, scoped evidence-backed incidents, state transitions, dedup/merge audit, two semantic skills, bounded automatic handoff, deterministic retrieval, review, executable proposal verification, digest approval, add-only application, outcome counts, maintenance checks, privacy controls and reversible installation.

No token optimisation, cloud service, telemetry, vector database, replacement agent, auto-push/deploy or unrelated bstack integration was added. A separate VS Code extension is deferred because native integration validation matters more than a dashboard.

Architecture and repository map are in [architecture.md](architecture.md). The implementation uses one package and Node's built-in SQLite; Zod is the only runtime npm dependency. Main state and the independent inbox use immediate transactions and WAL. The inbox can accept capture while the main store is locked, with explicit bounded failure if both are busy/full. Agent operations bind to repository and worktree identity.

## Install and use

From this checkout:

```sh
npm ci --ignore-scripts
npm run verify
npm pack
npm install --global ./bstack-all-0.1.0.tgz
```

Then, from a real repository:

```sh
bstack all init --dry-run
bstack all init
bstack all doctor --json
```

Use `--agents claude-code`/`codex` to select one adapter or `manual` for unsupported hosts. Project files changed are listed, unrelated settings are preserved, and no user-global agent configuration is written. The npm package is locally installable; it has not been published. A temporary-prefix tarball smoke test is recorded separately under `reports/package-smoke.json` in the source checkout.

For **Claude Code in VS Code**, initialise with `--agents claude-code`, restart the official extension's local session, approve its normal workspace trust and inspect `/hooks`. For **Codex in VS Code**, initialise with `--agents codex`, trust the project and exact ALL hooks through the host, then restart. Both use the integrated terminal for review/approval. Actual extension sessions remain unverified. [Detailed setup and manual live procedure](integrations.md).

## Automatic versus manual

Automatic within documented host capabilities: bounded redacted capture, conservative candidate creation, exact duplicate handling, local queue recovery, one default analysis offer/session, scoped matching safeguard pointers and durable state. At eligible prompt/start/Stop boundaries the existing agent can analyse a batch and prepare proposals through the bundled skill. No background hook is claimed to initiate an unsupported model turn. Existing subscription execution can consume quota.

Human interaction: approve host/project trust, review consequential claims/proposals, authorise exact verification execution and approve exact safeguard contents. Missing permissions, ambiguous evidence and unsupported environments require investigation/manual work. Applying creates new files only; existing source/tests/CI/lint/dependency/architecture edits require separate reviewed changes. No unrelated test is weakened or overwritten.

An incident becomes a verified safeguard only after established requirement evidence, corroboration, scoped semantic confirmation, a reviewable proposal and actual executable reproduction: baseline on both commits; expected failure on broken implementation; corrected pass; unrelated corrected baseline pass; unchanged tracked inputs and safeguard content. Digest approval and matching corrected HEAD gate application. Verified files remain useful without ALL. [Workflow commands](workflow.md).

## Actual results and their limits

The source checkout's `reports/` contains reproducible run evidence; these transient reports are intentionally excluded from the npm distribution.

| Layer | Executed evidence | Limit |
| --- | --- | --- |
| Strict build and software tests | `reports/software-verification.txt`: 44 software tests; unified `npm run verify` | Software/replay assertions, not real-user effectiveness |
| Deterministic scenarios | `reports/evaluation.json`: 14/14 | Semantic decisions are supplied; no classification-accuracy claim |
| Browser behaviour | `reports/browser-scenario.json` and `reports/card-proof.png` | Actual Chrome mouse input on representative server-generated HTML in a controlled document; not production navigation or live-agent origin |
| Claude CLI 2.1.325 capture | `reports/claude-host-smoke.json`: actual SessionStart, UserPromptSubmit, Stop, SessionEnd | Additional live run captured nine PostToolUse events; no VS Code UI, live tool-failure or Stop-continuation proof |
| Codex CLI 0.163.0 | `reports/codex-host-discovery.json`: actual app-server initialisation/hooks listing | Untrusted fixture hook definitions were not active; live trusted dispatch remains unverified |
| Performance | `reports/capture-benchmark.json`: measured whole-hook and prompt-boundary p95 below 150 ms in the recorded run | Single development machine; synthetic sequential workload, no guarantee |
| Package | `reports/package-smoke.json`: tarball install/bin/init/direct hook/review/pause/remove | Controlled hook invocation, not authenticated host dispatch |

The bounded Claude semantic experiment in `reports/claude-learning-smoke.json` completed one native-session batch over a replay-origin fixture candidate: it attached requirement/source evidence, confirmed a scoped requirement violation and prepared an unapproved local behavioural-test proposal. Nine actual PostToolUse events were captured; no permission denials were reported. Verification/approval/application were deliberately not authorised in that host session. The generated plan used an explanatory expected-failure string that would not match the actual assertion; that draft remains unverified and needs revision. Schema/skill guidance now requires a literal assertion marker, and draft revision preserves lineage without transferring verification/approval. This is live semantic handoff evidence, not a naturally observed real-world failure or model-quality benchmark. The initial run that left its batch pending is preserved separately as `reports/claude-learning-initial.json`.

Scenario A uses a real executable browser safeguard that fails a missing listener and passes corrected code, followed by a simulated detected recurrence. B dismisses an intentional preference change without a permanent rule. C replays Claude-origin evidence and Codex retrieval of the verified safeguard without the original transcript. The latter is cross-agent data continuity, not live cross-extension verification.

No competitive experiment against native memory, manual correction skills or other products was run. No longitudinal failure-rate denominator exists. ALL reports raw outcomes and `recurrenceRate:null`; it does not claim fewer failures, prevented recurrences or agent quality scores.

## Independent review and fixes

The requested independent review used a separate read-only reviewer. Reproduced defects were fixed with meaningful regressions: re-init/uninstall user-config preservation; verification that mutates tracked implementation inputs; repository-wide worktree backup deletion; custom-state handoff commands; secrets in structured analysis/proposals; escaped-child timeout; stale application locks; and queue capacity/fairness/crash recovery. An unfinished early handoff also now receives at most one Stop continuation; draft revisions preserve approval isolation. Follow-up review exposed reusable-slot races; the final implementation replaces that design with an independent SQLite inbox. The reviewer independently ran the targeted capture/review tests and found no remaining release-blocking queue defect. This is an engineering review, not a formal security audit.

## Acceptance evidence

| # | Initial acceptance criterion | Status/evidence |
| --- | --- | --- |
| 1 | Independently installable | Implemented; local npm tarball and package smoke |
| 2 | Non-destructive repository enrolment | Tested preservation, re-init, dry-run, removal and path spaces |
| 3 | Automatic Claude and Codex events | Partial: Claude four live CLI events; both adapters replay; trusted Codex live dispatch pending |
| 4 | Ordinary workflow needs no ALL mode | Implemented hook mechanism; actual VS Code normal-workflow validation pending |
| 5 | Corrections become candidates automatically | Implemented and replay-tested; Claude native prompt capture live |
| 6 | Semantic analysis without extra API subscription | Actual Claude host-session analysis and proposal over replay candidate; no extra API provider/key; Codex live handoff pending |
| 7 | Debugging does not become permanent learning | Policy/negative replay tests; semantic field accuracy not independently measured |
| 8 | Changes distinguished from failures | Schema/classification and supplied-decision scenario; model accuracy unproven |
| 9 | Durable across sessions | SQLite persistence and CLI process tests |
| 10 | Duplicates consolidate | Unique fingerprints, merge lineage and concurrent replay tests |
| 11 | Appropriate scope | Narrow policy, repository/worktree isolation tests; semantic judgment still reviewed |
| 12 | Confirmed incident produces proposal | Complete fixture lifecycle and focused host skill |
| 13 | Real executable safeguard verified | Actual Node and Chrome broken/fixed representative fixture runs |
| 14 | Safeguards independent of ALL | Applied check invoked directly and caught simulated regression |
| 15 | Consequential changes approved | Exact plan trust and proposal-digest gates; same-user processes cannot be authenticated as human |
| 16 | Concise batched review | Bounded batch/review commands and tests; human review-time improvement unmeasured |
| 17 | Pause and safe uninstall | CLI/control/config tests; retained safeguards |
| 18 | Existing configuration/work retained | Install/re-init/removal, add-only conflicts and dirty-work tests |
| 19 | Local private capture | No network/model in capture; private store, redaction, privacy tests; hosted-session data model disclosed |
| 20 | Unsupported capabilities disclosed | Integration matrix, doctor, troubleshooting and manual fallback |
| 21 | Unified verification passes | Final `reports/software-verification.txt` |
| 22 | Three scenarios demonstrated | A actual Chrome + replay; B policy/replay; C verified-check cross-agent replay |
| 23 | Compatibility claims evidenced | Restricted to documented/replay/actual probe levels; VS Code/Codex live gap remains |
| 24 | No fictional background/production result | No autonomous background model; fixtures, live probes and unrun studies clearly separated |

## Security, licensing and remaining work

Sensitive runtime state stays outside tracked repository files. Capture is local, bounded and fail-open; structured inputs are validated and common secrets are rejected/redacted. Host execution inherits that host's provider handling. Verification code runs with OS permissions: file snapshots are not a security sandbox, detached descendants can escape cleanup, and same-account approval cannot authenticate a human. Retention removes excerpts, not all copies in analyses/audits; deletion is logical, not forensic. [Full boundaries](privacy-security.md).

Selective pstack correction/verification skill adaptation is attributed to revision `bf0c7cd80abdbf7fe47b634978a7d1b4071f71a7` (0.15.42), MIT copyright Lauren Tan. Required licence text is retained in [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md). Other researched projects are capability references, not bundled runtime code. [Research matrix](research.md).

The five most consequential remaining weaknesses and next improvements:

1. Complete trusted Codex dispatch, live continuation/tool/compaction coverage and both actual VS Code workflows. Until then, keep those claims at documentation/replay level.
2. Evaluate semantic classification/root-cause quality on blinded real corrections, changed preferences and debugging; quantify false learning and user review burden.
3. Add a practical sandboxed verification provider and stronger user-facing approval boundary for untrusted code; never claim Git snapshots enforce OS isolation.
4. Extend reviewable intervention preparation to existing source/tests/CI and dependency-heavy historical environments, with narrow policies and reversible diffs. Current automatic application is add-only.
5. Integrate approved safeguards into normal repository checks through reviewed changes and measure real recurrence opportunities/outcomes. Store counts alone do not establish benefit over a manual correction skill.

These are explicit incompleteness/validation limits. The package is useful for controlled trials of the lifecycle; the full original release acceptance is not yet established as production-ready.
