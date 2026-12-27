# Architecture

ALL remains one strict TypeScript/Node package: native hook adapters → bounded observations/inbox → SQLite incidents/evidence → bounded host-session semantic analysis → immutable proposals → explicit review → broken/fixed verification → safe application → normal-check integration → observed outcomes.

No daemon, cloud service, embeddings store or replacement coding agent was added. Zod is the sole npm runtime dependency; Node's built-in SQLite uses WAL, immediate transactions, schema migrations and unique event identities. The separate inbox permits bounded capture while the lifecycle database is busy. If both stores are busy/full, capture may be skipped and records a best-effort diagnostic; it never blocks normal coding indefinitely.

| Module | Responsibility |
| --- | --- |
| `domain`, `storage`, `repository` | validated boundaries, state machine, schema 4, worktree identity |
| `adapters`, `capture`, `hook`, `queue`, `health` | native normalization, candidate signals, local inbox, fail-open diagnostics |
| `engine` | evidence-backed incidents, scope/merge policy, batches, indexed retrieval, proposals, outcomes |
| `changes` | exact originals/hashes, constrained modifications, protected checks, reviewed diffs, preserved modes |
| `verification`, `sandbox` | immutable commits, isolated snapshots, explicit execution digests, optional provider |
| `integration` | static discovery hints, declared normal-check binding, integration/observation receipts and drift |
| `review`, `cli`, `standalone` | one-terminal two-decision review, low-level commands and unique binary |
| `installer`, `namespace`, `privacy`, `importer` | reversible managed config, ownership-safe dispatch, deletion and explicit history import |
| `skills/` | two focused semantic/verification workflows through the current host session |

## Identity and storage

Git identity hashes the real common-directory path; worktrees share history but remain deliberately enrolled and mutation-bound. Independent clones, identical folder names and unrelated non-Git directories do not merge. Non-Git identity hashes its full canonical path. Moving repositories requires explicit migration not implemented here.

Sensitive state is outside tracked files: lifecycle and inbox SQLite files, enrolment/control records, installation backups, verification logs, application journals and bounded health diagnostics. Owner-only directories/files are enforced. Schema 2→4 preserves 0.1 data transactionally. Retrieval metadata is backfilled once; unchanged old proposal bytes/digests remain intact.

## Observation and analysis

Only meaningful selected excerpts are retained. Corrections produce uncertain candidates, not semantic conclusions. Classification requires a host-agent decision with supporting evidence, established requirements, narrow scope and explicit uncertainty. Broad/global learning stays disabled. Leases, session budgets, backoff and one recorded Stop continuation prevent repeated or recursive analysis. An early offer that remains unfinished may be repeated once at Stop; there is no model-starting background hook.

Current deterministic prompt detection remains English and incomplete. Ordinary prompts without a candidate signal are not retained or sent to a separate semantic model. Unsupported/malformed/oversized events and inbox saturation produce bounded diagnostics without raw input. Events never dispatched by a host cannot be counted.

## Retrieval

A bounded metadata index selects up to three relevant safeguards before parsing file bodies or hashing current files. Queries use at most 32 terms from 2048 characters and inspect at most 100 metadata rows. Delivered IDs are tracked per repository/worktree/session, so newly relevant work can retrieve another safeguard. Known successful normal checks in the same session suppress redundant pointers. File/config drift prevents enforcement claims; context remains bounded.

## Proposals and review

Add-only proposals still work. Small modifications need exact original content/hash and a purpose. Sensitive hidden/account/auth paths and dependencies remain excluded. Existing tests and known verification entrypoints cannot be destructively replaced by relabelling them as architecture. Supported package script changes preserve old commands and append a restricted simple Node/npm check; masking shell syntax is refused. These structural rules do not prove arbitrary new code's semantic harmlessness—review remains necessary.

Review prints evidence, exact changes, commits, commands and provider risks before requesting verification authorisation. After actual success it requests separate exact-content approval/application. Defaults deny, there is no affirmative automation flag, and interactive review refuses piped input. Same-user automation cannot be cryptographically distinguished from a human; host/user consent remains a trust boundary.

Application is locked per worktree. It preflights every file, rechecks originals immediately before atomic replacement, preserves existing modes and journals originals/new hashes. Matching partial writes can resume after crashes; conflicts retain user work. No destructive checkout, reset or stash is used. A hostile same-user process can still race filesystem checks; this is not OS-level compare-and-swap or a tamper-proof audit.

## Verification and normal enforcement

Git commits are exported into bounded regular-file snapshots; symlinks/submodules and oversized snapshots are rejected. Original baseline checks run on both states. Proposed changes overlay exact originals, then the same regression check must fail with its literal marker on broken code and pass on corrected code. The corrected unrelated baseline must still pass, and input/check hashes must stay unchanged after each phase.

A normal integration command must bind to an actual `package.json` test/check/verify declaration. Both snapshots must have the same resulting declaration hash. That command must detect the broken state and pass the corrected state; a standalone new-test command cannot manufacture integration. The current adapter covers declared npm scripts and a declared `node --test` convention. Other language/CI environments need reviewed explicit adapter work and must not be labelled integrated merely because a command was supplied.

Deployment stages are derived separately from incident states: proposed, verified (before application), applied, integrated, observed, and drifted. Integration receipts name the immutable plan and declaration hash; later successful native-shaped normal-check observations can advance to observed only while files/config still match. These observations are not authenticated telemetry or proof of prevention.
