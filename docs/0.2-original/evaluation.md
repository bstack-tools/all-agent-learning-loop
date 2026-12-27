# 0.2 evaluation evidence and methodology

Evidence levels remain separate. The source checkout's `reports/0.1.0/` preserves prior results. The new reports do not convert replay tests into live host claims.

## Software correctness

`npm run verify` builds strict TypeScript, runs critical 0.1 regressions plus new daily-driver tests, replays the existing fourteen scenarios, evaluates detection and checks package contents. New tests exercise the two consent boundaries/default denial, normal-check provenance, existing-file conflicts/protected checks/modes, per-safeguard retrieval, inbox recovery of lifecycle effects, namespace ownership, interruption handling and CLI failure statuses. Test-fixture approvals are simulated software inputs, not human approvals of real safeguards.

## Correction detection

`fixtures/corrections.json` is an author-labelled synthetic English dataset: development and fixed held-out splits, with candidate-opportunity labels. Ambiguous corrections may warrant triage but are not automatically failures. Ordinary debugging and changed preferences are negatives. No private history was used.

`npm run evaluate:detection` records category TP/FP/TN/FN, precision, recall and false-positive rates. On the fixed 32 held-out examples, current detection found 13/17 opportunities with 0/15 negative false positives (precision 100%, recall 76.5%). The preserved 0.1 matcher found 6/17 with one false positive (precision 85.7%, recall 35.3%). Per-category results and all four missed IDs remain in `reports/detection-020.json`. There was no separate semantic invocation during this deterministic evaluation.

These are small synthetic results, not everyday-user estimates or model classification accuracy. The held-out cases were not subsequently used to tune extra phrase rules. Indirect and non-English corrections remain a known weakness; unknown host dispatch and skipped capture have no observable complete denominator.

## Latency and retrieval

`npm run benchmark` measures sequential synthetic capture and independent whole-hook processes, including Node startup and excluding host startup/model time. `node benchmarks/retrieval.mjs` additionally seeds a synthetic 100-proposal ×10-file ×65000-byte history (65 MB) to check unrelated-task retrieval. It scores bounded metadata before reading file bodies. The recorded populated-store run measured in-process p95 12.3 ms and whole-hook p95 85.7 ms. These are one machine's measurements, not a guarantee or real safeguard-outcome dataset.

Capture is local and bounded. Inbox draining in hooks has a time budget; explicit CLI processing can do more. Saturation/unsupported payload diagnostics are best effort and bounded, not a lossless activity log. A pause is not reported as an inbox failure.

## Actual live development

`scripts/live-lifecycle-020.mjs` creates a persistent disposable shipping-quote repository. Claude CLI implemented an explicit requirement and committed working code. A controlled one-operator regression was committed. An ordinary correction prompt then arrived through native hooks; one automatic semantic batch confirmed the failure and generated a real boundary test with a literal assertion marker and the declared `npm run test` integration command. There is no manual/replay observation insertion in this script.

The actual broken commit is `aaea7c87e4ae5fc485f352367401fdef44b63057`; corrected commit `0693aabe01b22380c01017b7bd7347f429a3d797`. The generated file is `quote.boundary.test.mjs`. After explicit verification-only consent on 2026-11-16 (Asia/Singapore), direct and normal checks detected the actual broken commit and passed the corrected commit, with all baseline runs passing. The user subsequently supplied separate exact-content approval, and ALL applied the unchanged test without configuration/dependency changes or commits. A fresh actual Claude session then passed standalone `npm run test` and produced the native observed receipt. The exercise harness temporarily reintroduced the comparison regression without a commit; a later fresh Claude session failed that normal check with the literal assertion marker, and native capture recorded a detected recurrence and reopened the incident. The harness restored the exact corrected source and the normal check passed again. The guard, package declaration and Git HEAD remained unchanged. Evidence is in `reports/live-exercise-020.json`; the incident remains reopened for review.

The first unconstrained check session passed but did not yield an attributable normal-command receipt; it is preserved in `reports/live-exercise-020-initial.json`. The successful retry requested one standalone `npm run test`. This establishes the supported command shape, not general compound-shell attribution. Status is recorded in `reports/live-lifecycle-020.json` and the release report. The regression is controlled live development, not an unprompted real-world incident or longitudinal result.

The user requested actual VS Code UI verification be recorded blocked. Trusted Codex hook dispatch also needs host review/trust which this session does not grant. Installed configuration and replay coverage are separate evidence levels. See integrations.md for exact remaining steps.

## Daily usability and outcomes

The new TTY interaction model is one command plus two explicit decisions, rather than manually copying proposal IDs and plan/proposal digests between multiple commands. Automated IO tests assert two prompts. Human review duration and productivity improvement are **not measured** by simulated inputs. `interactive-review-ms` is wall time including verification waits, not active human reading time.

The controlled Claude correction used one automatic analysis batch within the existing session. Underlying model-request/token overhead is not measured. No separate API subscription is required. Core metrics distinguish applied, integrated, observed and detected outcomes. This trial has one applied, integrated and subsequently observed safeguard (1/1); this single controlled-trial count is not a population effectiveness rate. Known recurrences and manually reported opportunities still do not establish a complete recurrence denominator.

No comparative live study, cross-agent live continuity, independent semantic-quality study, long-term failure reduction or productivity gain is claimed. Scope/negative tests demonstrate policy behaviour, not population rates of false learning.

## Reproduce

```sh
npm run verify
npm run benchmark
node --disable-warning=ExperimentalWarning benchmarks/retrieval.mjs
node --disable-warning=ExperimentalWarning scripts/sandbox-probe.mjs
node --disable-warning=ExperimentalWarning scripts/sandbox-verification.mjs
node --disable-warning=ExperimentalWarning scripts/package-smoke.mjs
node --disable-warning=ExperimentalWarning scripts/upgrade-smoke.mjs
```

Sandbox probes require macOS and permission to apply an additional Seatbelt policy. Native-host scripts use existing credentials/allowance and stay outside ordinary automated verification. Never rerun `develop` over the preserved live repository or generate trust/approval responses automatically. The optional real-Chrome fixture demo from 0.1 remains available, but is not substituted for 0.2's native live lifecycle.
