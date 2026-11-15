# Evaluation and verification methodology

Evidence levels are kept separate:

1. **Software correctness:** `npm test` validates schemas, lifecycle gates, adapters, evidence, scope, installation, privacy, concurrency, queues, timeouts and real CLI behaviour. Tests create controlled temporary repositories; none reads private historical data.
2. **Synthetic replay/fixture execution:** `npm run evaluate` runs fourteen scenarios. Semantic decisions are supplied to test policy/lifecycle; this does not measure model classification or root-cause accuracy. Executable safeguards run against actual broken/corrected Git fixtures.
3. **Real application fixture:** `scripts/demo-browser.mjs` uses installed Chrome and a localhost fixture server. It fetches the fixture response, loads the HTML in a controlled Chrome document, sends actual CDP mouse input and checks the resulting visible section. A screenshot is retained. Loading the response into a controlled document avoids an observed flaky local-navigation startup path; it does not establish production navigation/network compatibility.
4. **Installed host probes:** `scripts/claude-host-smoke.mjs` invokes the installed Claude CLI on one harmless prompt with tools/MCP/session persistence disabled; this can consume subscription allowance. `scripts/host-discovery.mjs` initialises Codex app-server and lists hooks without a model turn or trust bypass. The additional `scripts/claude-learning-smoke.mjs` runs real semantic handoff over a replay-origin candidate: the completed batch generated an unverified proposal, with the draft-quality limitation recorded. Each report says what was and was not observed.
5. **Live VS Code/agent experiments:** not completed. Follow `integrations.md` to establish real trusted dispatch and end-to-end semantic learning.
6. **Longitudinal outcomes/competitive comparisons:** not run. No claim of lower recurrence, less review time or superiority over native memory/manual correction skills is justified yet.

## Fourteen replay scenarios

| # | Failure or confound | Deterministic assertion |
| --- | --- | --- |
| 1 | Shared requirement changed on one route only | Check every route's public limit against the established value |
| 2 | Interaction visually exists but effect missing | Public interaction effect fails broken state and passes fixed state; separate real Chrome demo exercises mouse input |
| 3 | Refactor breaks unrelated feature | Search behaviour regresses while formatting baseline stays green |
| 4 | Invalid configuration | Port-domain check fails invalid config, mode baseline remains correct |
| 5 | Optimisation harms required quality | Minimum output quality is preserved independently of dimensions |
| 6 | Wrong module boundary | Deterministic dependency-graph fixture rejects forbidden internal edge; no production language parser claim |
| 7 | Intentional preference change | Supplied semantic decision dismisses it; no permanent prohibition |
| 8 | Failed exploratory command | Ordinary no-match command creates no incident |
| 9 | Project rule overgeneralised | Global scope is rejected |
| 10 | Malicious transcript | No command/application/approval side effect; captured text stays evidence |
| 11 | Ineffective regression test | Check passing both broken/fixed states cannot be approved |
| 12 | Duplicate observations | Idempotent evidence and candidate; separate multi-process test verifies concurrent writes |
| 13 | Safeguard becomes obsolete | Explicit retirement preserves audit and executable file; retrieval stops; includes cross-agent replay |
| 14 | Weakening an existing test | Proposal cannot overwrite it |

Scenario A's real browser regression, B's changed-preference dismissal and C's Claude→Codex continuity are all demonstrated, with capture/semantic evidence labelled replay/supplied. Independent checks work after application without ALL. Detection of a simulated recurrence is not proof that it was prevented in normal development.

## Performance

`npm run benchmark` records 200 in-process captures after twenty warmups, sixty independent hook-process invocations and fifty prompt-boundary invocations. Hooks run sequentially against local WAL SQLite. Whole-process measurements include Node startup and exclude host startup; no model or verification suite is in capture. p50/p95/max and machine/runtime metadata are saved in `reports/capture-benchmark.json`. The initial p95 target is 150 ms, not a platform guarantee.

Do not compare these measurements to unsupported hosts or heavy real repositories without rerunning representative workloads. Queue overflow and fail-open capture may lose events, so event count is not a perfect activity log.

## Reproduce

```sh
npm ci --ignore-scripts
npm run verify
npm run benchmark
node --disable-warning=ExperimentalWarning scripts/demo-browser.mjs
node --disable-warning=ExperimentalWarning scripts/host-discovery.mjs
node --disable-warning=ExperimentalWarning scripts/claude-host-smoke.mjs
```

Chrome defaults to `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`; `ALL_BROWSER` selects another path for the direct harness, but the built-in verifier deliberately does not inherit arbitrary environment variables. Edit the reviewable fixture plan/harness when using another browser path. Localhost/browser permissions may be required. Host smoke is deliberately separate from ordinary software verification to avoid paid/quota-consuming calls in the test suite.

The skill-creator frontmatter validator was run on both bundled skills using an isolated temporary Python environment because the default Python lacked PyYAML. No Python runtime is required by the installed product.
