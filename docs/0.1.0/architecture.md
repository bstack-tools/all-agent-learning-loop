# Architecture and decisions

One independently installable TypeScript/ESM npm package exposes the `bstack all` namespace. Node 24.13's built-in SQLite avoids a native addon and a server. The SQLite API is experimental on the tested Node version. Strict Zod schemas validate host events, semantic decisions, proposals and configuration. Domain state transitions are separate from agent adapters, filesystem operations and execution.

```mermaid
flowchart LR
  H[Native host hooks] --> C[Bounded redacted capture]
  C --> D[(Local SQLite WAL)]
  C --> Q[Bounded crash queue]
  Q --> D
  D --> I[Conservative candidates]
  I --> B[Leased bounded batch]
  B --> A[Existing host agent + focused skill]
  A --> E[Evidence-backed semantic decision]
  E --> P[Local reviewable proposal]
  P --> V[Explicitly authorised broken/fixed verification]
  V --> R[Human digest approval]
  R --> F[Add-only safeguard files]
  F --> T[Repository checks usable without ALL]
  T --> O[Explicit observed outcomes and drift review]
  O --> D
```

## Modules

| Path | Responsibility |
| --- | --- |
| `src/domain.ts` | strict schemas, confidence/scope policy, state machine |
| `src/repository.ts` | physical Git/common-directory identity; non-Git fallback |
| `src/security.ts` | bounded reads, redaction, path/symlink validation, atomic writes |
| `src/storage.ts` | WAL SQLite, transactions, migrations 1→2, typed row access |
| `src/adapters.ts` | official host payload normalization and conservative signals |
| `src/capture.ts`, `src/hook.ts` | fail-open capture, queue recovery, bounded handoff/retrieval |
| `src/engine.ts` | candidates, evidence, semantic policy, proposals, leases, dedup, retrieval, outcomes, retention |
| `src/verification.ts` | immutable Git snapshots, bounded argv execution, evidence, approval/application |
| `src/installer.ts` | version discovery, config merge, reversible install, owner-aware operation locks |
| `src/importer.ts`, `src/privacy.ts` | explicit versioned history import, repository-wide local deletion |
| `src/cli.ts` | thin command surface over the same modules |
| `skills/` | two semantic/verification workflows, adapted selectively from MIT pstack |
| `tests/`, `fixtures/`, `benchmarks/`, `scripts/` | software boundaries, deterministic replay, real fixture/browser checks, release probes |
| `reports/`, `docs/` | actual run evidence and product/engineering documentation |

No daemon, account-wide scanner, embeddings service, additional model provider, replacement agent or shared bstack infrastructure is introduced. A separate VS Code UI is deferred; native integrations and the CLI provide the working surface.

## Identity and branches

Git identity is SHA-256 of the real Git common-directory path, not the remote URL or folder name. Worktrees of one physical repository share incident history. Independent clones remain separate. Non-Git identity is SHA-256 of its real full directory path. Moving a non-Git directory or relocating a Git clone creates a new identity; migration across moves is not implemented. This conservative choice favours isolation over portability.

Each worktree is deliberately enrolled and has its own configuration, candidates, leases and proposal application context. Branch information is recorded when available to the CLI; the lightweight hook manifest uses `branch:null` rather than a stale branch snapshot. A proposal is applied only at the immutable corrected commit from its verification. Switching branches in one worktree does not erase incident history; the known content check prevents injecting pointers to absent/changed safeguards.

## Persistence and recovery

Runtime state lives outside the repository: `all.sqlite` plus WAL/SHM, `enrolled/`, `control/`, `installations/`, `queue.sqlite` plus its WAL/SHM, `verification/`, operation locks and temporary application journals. Directories require owner-only permissions, and DB files are mode 600. SQLite immediate transactions serialize incident creation, leases, migration and review transitions. Unique event fingerprints and incident-evidence relations make replays idempotent.

Busy hooks wait briefly (40 ms SQLite busy timeout) and enqueue already-redacted validated observations into a separate bounded SQLite inbox. A later enrolled worktree boundary drains its own records without another repository starving it. Overflow is dropped to keep coding usable; this is a known capture-loss condition, not lossless logging. Inbox transactions enforce capacity and own consumption. A crash after main-store commit but before inbox deletion replays the same unique ID safely. Invalid records are discarded. If both databases are busy, capture can be dropped explicitly to keep hooks bounded. Hook diagnostics are opt-in via `BSTACK_ALL_DEBUG=1`.

Install uses an owner-aware lock and a pre-write journal. Unchanged configuration is restored byte-for-byte; later unrelated changes survive re-init and uninstall. Files are compared immediately before write. A crash may leave a partial install; rerun init to reconcile. Application locks recover dead processes. Add-only apply journals allow exact partial-file recovery, while conflicting user files are preserved. SQLite integrity is independent from multi-file repository writes; application commits the state only after all exact files exist.

These operations protect against common accidental races. A hostile process sharing the user's OS account can alter DB/config/files and defeat these controls; ALL is not an OS trust boundary.

## Lifecycle

Observation → candidate → investigating/confirmed/dismissed/duplicate → proposed → approved → implemented → verified → monitoring. Evidence-backed recurrence can reopen a resolved incident. Retirement retains audit history and never deletes executable checks. The transition map rejects shortcuts, such as candidate→verified. Special operations enforce confirmation evidence, exact approval digests and recorded verification.

A semantic decision distinguishes established requirements, observed/expected behaviour, uncertainty, root-cause hypotheses and an optional corroborated root cause. Confirmation needs confidence ≥0.8, requirement evidence, distinct supporting excerpts and a failure classification. Root-cause confirmation needs ≥0.9 and two citations. These are structural prerequisites, not a proof that an agent's judgment is correct. Human review remains necessary for consequential claims.

Exact repeated observations/corrections consolidate automatically within a session/worktree. Similarity produces scoped merge candidates; `merge` records an explicit rationale and lineage. Different confirmed root causes/scopes are not merged automatically. Additional evidence never increments recurrence. Outcomes require distinct named opportunities plus linked evidence; counts are observed reports, not an inferred failure denominator.

## Prevention and execution

The agent selects the cheapest appropriate intervention using existing project conventions. Stronger structure can be preferable but is not mandatory. Initial automatic application supports new files only. Existing code/test modifications, lint/CI changes, dependency installation and architectural refactors remain manual changes. Prose-only interventions can be recorded/proposed but cannot be falsely approved as executable verification; manual evaluation is still needed.

Verification resolves refs to commit hashes, exports only regular tracked files, rejects links/submodules, caps snapshots at 5000 files/25 MiB/1 MiB per file, and never checks out the user's workspace. It runs an unrelated baseline on both snapshots, adds the exact safeguard, runs the same check on both and repeats the corrected baseline. Historical inputs and safeguard bytes must remain unchanged at each observation boundary. A passing baseline plus expected broken assertion plus corrected pass is required. Generated outputs may exist, but mutating tracked inputs rejects evidence.

Commands use argv with no shell interpolation, minimal environment, empty temporary HOME, timeouts, output bounds and process-group cleanup. A hard deadline returns even when an escaped child retains pipes. Detached descendants can escape cleanup and trusted scripts retain OS/network capabilities: review commands and use an external sandbox for untrusted code. Snapshot verification cannot prove malicious scripts behaved honestly between checks.
