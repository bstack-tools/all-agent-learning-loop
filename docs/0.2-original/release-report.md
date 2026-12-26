# bstack ALL 0.2 delivery report

The first tagged distribution is [v0.2.0-rc.1](../releases/v0.2.0-rc.1.md). The evidence below records the 0.2 development cycle; release-specific software, package and upgrade receipts are under `reports/` with the `0.2.0-rc.1` suffix.

Status: **daily-use release candidate with explicitly blocked live stages**, not a completed VS Code daily-driver validation. The 0.1 architecture and relevant regressions are preserved. No unrelated bstack product was implemented. The user's 0.2 brief governs this cycle.

## What changed

- One-terminal batched review prints evidence, full changes, immutable commits/commands and risks, then asks two separate default-deny questions: authorise verification; approve exact verified contents and apply. No copied IDs/digests are needed in the interactive path. Low-level commands remain.
- Immutable existing-file proposals pair original content/hash and purpose. Small validation/architecture edits and protected additive check changes are supported. Package changes preserve old commands and unrelated settings; masking shell suffixes are rejected. Modes, last-moment preconditions, dirty-work refusal and journalled recovery preserve user work. Broad refactoring/dependency/auth changes remain excluded.
- Safeguards have distinct proposed, verified, applied, integrated and observed stages. Normal enforcement requires an inspected package declaration/hash and actual broken/fixed runs of that normal command. Standalone check success cannot manufacture integration. Config/file drift invalidates current claims.
- Native-shaped successful normal checks can record subsequent exercise; a known literal-marker failure can reopen a resolved incident and record one detected recurrence per unresolved episode. Direct and inbox recovery paths share idempotent effects. No prevention or denominator is invented.
- Broader conservative correction detection is evaluated on a labelled dataset. It still produces uncertain candidates, not permanent rules. Best-effort capture diagnostics disclose skipped/unsupported work.
- Per-safeguard session dedup replaces whole-session suppression. Bounded metadata is scored before loading at most three relevant file bodies, preserving responsiveness on populated histories.
- Optional experimental macOS Seatbelt execution has measured network/outside-write restrictions, inherited by children; **outside reads remain allowed**. It is not full untrusted-code/privacy isolation, uses a deprecated interface and has no silent fallback.
- The npm package owns unique `bstack-all`. An explicit independent dispatcher supports `bstack all` without overwriting another namespace owner. There is no shared product framework or token-optimisation dependency.

## Installation and migration

```sh
npm ci --ignore-scripts
npm run verify
npm pack
npm install --global ./bstack-all-0.2.0-rc.1.tgz
cd /path/to/repository
bstack-all init --dry-run
bstack-all init
bstack-all doctor
```

Optional namespace, in a directory on PATH:

```sh
bstack-all namespace inspect --bin-dir "$HOME/.local/bin"
bstack-all namespace install --bin-dir "$HOME/.local/bin"
bstack all review
```

0.2 is not published to npm; the tarball is the local install artifact. Use the same custom `--data` directory if applicable. Schema 2/3→4 migration is transactional and preserves old records/digests. Run init for each enrolled worktree before restarting hooks, preserving user settings and adapter selection. Backup private state with all sessions stopped if rollback matters; 0.1 cannot open schema 4. [Full migration/namespace ownership procedure](../migration-0.2.md).

## Actual live development and exact consent boundary

The persistent repository `/private/tmp/bstack-all-020-live/shipping-project` was created with an explicit shipping requirement and existing smoke harness. The actual Claude CLI implemented/committed working code. The harness then introduced and committed a controlled `>=`→`>` threshold regression. An ordinary correction prompt arrived through native UserPromptSubmit; there was **no replay/manual observation insertion** in this cycle's live script.

The native session completed one automatic semantic batch, confirmed the regression with requirement/source evidence and generated `quote.boundary.test.mjs`. Its assertion marker is the literal `FREE_SHIPPING_AT_EXACT_THRESHOLD`; its integration command is the existing `npm run test` declaration (`node --test`). It prepared a plan using actual broken commit `aaea7c87e4ae5fc485f352367401fdef44b63057` and corrected commit `0693aabe01b22380c01017b7bd7347f429a3d797`.

**Historical verification passed after the user's explicit verification-only authorisation.** On 2026-11-16 (Asia/Singapore), ALL ran the exact previously reviewed plan. Both the direct safeguard and normal `npm run test` failed on the actual broken commit with the literal marker and passed on the corrected commit. The unrelated baseline passed on both commits and again after the safeguard overlay; no timeout or output truncation occurred. The normal package declaration/hash was bound successfully. Results are retained in `reports/live-verification-020.json` and the proposal's private verification receipt.

**The user separately approved and ALL applied the exact verified contents.** `quote.boundary.test.mjs` now exists in the disposable live repository and matches proposal digest `3bc51affdb749def2ac862bff719e531481945836114e044bfd6fd8a21cf0067`. The existing `npm run test` declaration discovers it without any configuration/dependency change. ALL records the safeguard as integrated, based on the declared normal command's historical broken/fixed evidence and matching applied file/configuration hashes. Receipts are `reports/live-application-020.json` and `reports/live-deployment-020.json`. No commit, push or host-trust change occurred during verification, application or the subsequent exercise.

**The live Claude lifecycle is complete through subsequent exercise and controlled recurrence detection.** A fresh actual Claude session ran standalone `npm run test`, passed, and produced a native normal-check observation; ALL records the safeguard as observed. The exercise harness temporarily reintroduced the same comparison regression without a commit. A later fresh Claude session ran the same normal command, encountered the literal assertion failure, and native capture recorded one known encounter and detected recurrence, reopening the incident. The harness restored the exact corrected source; the final normal check passed. The approved test, package declaration and Git HEAD were unchanged. Evidence is `reports/live-exercise-020.json`. The incident remains reopened for review after this deliberately detected episode; source restoration does not silently resolve it.

The first unconstrained subsequent session also passed the test, but its shell command was outside the conservative normal-command recognizer and did not produce an enforcement receipt. That attempt is preserved in `reports/live-exercise-020-initial.json`. The successful retry explicitly requested one standalone `npm run test`; this establishes that supported command shape, not arbitrary compound-shell attribution. No replay or manually inserted observation supplied either successful receipt.

The current immutable proposal digest is `3bc51affdb749def2ac862bff719e531481945836114e044bfd6fd8a21cf0067`. Plan digest `63dd427c58ed65096f1839260e58988bbf4f10c87836145545a1346fa3b5ae4a`. Authorised execution ran seven bounded Node/npm invocations across file snapshots; no dependencies are installed, and the selected process provider has OS/network permissions. The user first authorised this exact verification plan, then separately approved applying the exact proposal contents; both decisions are recorded.

## Host compatibility evidence

| Evidence stage | Result |
| --- | --- |
| Configuration installed | Actual disposable repository for Claude and Codex; preservation/upgrade tests separately |
| Native Claude dispatch | Actual SessionStart, UserPromptSubmit, PostToolUse, Stop and SessionEnd across actual development, correction and subsequent-check sessions |
| Native candidate | Actual ordinary correction, not a replay payload |
| Semantic request/completion | One actual host-session batch completed |
| Generated safeguard | Actual host-authored boundary test; historical direct/normal-command verification now passed after explicit user consent |
| Subsequent safeguard exercise | Actual fresh Claude CLI session; standalone normal command passed and native observed receipt recorded |
| Later recurrence | Actual later Claude CLI session; controlled comparison regression failed normal check, native receipt reopened incident; source restored |
| Trusted Codex dispatch | Blocked by required host trust/review interaction; not bypassed |
| Actual official VS Code sessions | User explicitly requested these be recorded blocked; extensions installed, UI not driven |
| Cross-agent continuity | 0.1/new software replay retained; no live Codex/extension continuity claim |

[Exact remaining host/UI procedure and evidence checklist](../integrations.md). Configuration, discovery, native dispatch and every subsequent stage are kept separate. CLI evidence is not extension compatibility.

## Actual software, benchmark and usability evidence

Final outputs are in the source checkout's `reports/`; private/transient run reports are excluded from the package. Previous 0.1 evidence is preserved in `reports/0.1.0/`.

| Experiment | Evidence and practical limit |
| --- | --- |
| Strict build + software regressions | `software-verification-020.txt` / `software-020-tests.txt`; 65/65 tests: 0.1 regression boundaries plus meaningful new daily-driver tests |
| Fourteen existing deterministic scenarios | `evaluation.json`; replay/supplied semantic decisions, not model accuracy |
| Correction evaluation | `detection-020.json`: 32 held-out synthetic examples, TP13/FP0/FN4/TN15, precision100%, recall76.5%; baseline TP6/FP1/FN11/TN14. Category counts/misses retained |
| Hook latency | `capture-benchmark-020.json`; actual synthetic sequential process timing, single machine, excludes host startup |
| Populated-store retrieval | `retrieval-benchmark-020.json`: synthetic 65 MB history, in-process p95 12.3 ms, whole-hook p95 85.7 ms in the recorded run; not real safeguard outcomes |
| Optional provider | `sandbox-020.json`, `sandbox-verification-020.json`: direct/child outside-write and network-bind denials, outside reads allowed, full synthetic broken/fixed/normal command passed |
| Installation/package/upgrade | `package-smoke-020.json`, `upgrade-020.json`: actual tarball/bin/config preservation, 0.1→0.2 migration, dispatcher ownership and uninstall; no live host trust implication |
| Full controlled live cycle | `live-lifecycle-020.json`, `live-verification-020.json`, `live-application-020.json`, `live-exercise-020.json`; actual Claude CLI, separate user decisions, one controlled recurrence detected |
| Independent review | `independent-review-020.md`; concrete defects reproduced/fixed, final relevant tests independently rerun |

Measured/design distinctions:

- Interactive software tests assert one command plus two explicit decisions. This is an interaction-model improvement, not measured human productivity or review duration.
- `interactive-review-ms` includes user think time and command waits. No real human reading-time study has run.
- The live correction completed one bounded automatic analysis batch in the existing session. Underlying model request/token overhead is unknown; no additional API key/provider was needed.
- Known detector misses remain reported. Capture diagnostics are bounded/best effort, and events a host never dispatches have an unknown denominator.
- The controlled live trial has one applied safeguard with matching normal-check integration and subsequent native exercise receipts (1/1), plus one deliberately introduced recurrence detected. This is a single-trial count, not a real-world effectiveness rate. CLI metrics recheck matching declarations/files when computing integration rate.
- Scope rejection and negative replay tests do not establish a real-world false-learning rate. One controlled incident is not a semantic-quality benchmark.
- No longitudinal productivity gain, recurrence reduction, prevented failures or superiority over existing tools is claimed.

## Independent review and fixes

A separate read-only reviewer reproduced false integration claims, masked/relabeled weakened checks, a last-moment write race, executable-mode loss, slow unrelated retrieval, interrupted-success inference, inbox enforcement omissions, self-generated learning recursion and ambiguous CLI success on rejected verification. Fixes bind provenance, constrain/preserve checks, recheck/retain modes, index relevance, reject uncertain completions, recover effects idempotently and return honest exit statuses. Follow-up review independently passed 39 relevant tests and found no remaining release-blocking defect in those deltas. This is an engineering review, not a formal security audit.

## Release criteria and remaining work

Relevant 0.1 regressions remain passing. New functionality has automated behavioural tests. The interactive path reduces manual operations and preserves separate consent. Verified safeguards have a tested normal-enforcement path, existing-file changes have constrained exact preconditions, capture remains local/lightweight, and upgrade/uninstall preservation is tested. No separate paid API key is required.

The full controlled Claude CLI lifecycle is demonstrated: native capture, automatic analysis, generated safeguard, user-authorised historical verification, separate exact-content approval, safe application, normal-check integration, subsequent native exercise and later controlled recurrence detection. Trusted Codex dispatch and both actual VS Code workflows remain blocked by host/UI review. Those host stages are not marked complete or substituted with replay results. This package remains a release candidate rather than a fully accepted daily-driver release for the requested VS Code experience.

Highest-priority next work: collect genuine trusted Codex and extension stages; validate additional language/CI bindings; evaluate indirect/non-English corrections and real semantic false learning; measure review burden and longitudinal recurrence opportunities. The optional provider deliberately stops short of confidential-data isolation.

[Architecture](architecture.md), [workflow](workflow.md), [privacy/security](privacy-security.md), [evaluation](evaluation.md), [third-party notices](../../THIRD_PARTY_NOTICES.md). Selective MIT pstack skill adaptation retains its recorded upstream revision and licence; new runtime changes are independent.
