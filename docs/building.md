# Build, test and package

To prepare a GitHub release, run `node scripts/prepare-release.mjs`. It builds the files in `release/` and prints the command that publishes them. It publishes nothing itself.

To check a change, run the first three commands. The rest prepare a release. The `reports/learning-030/` and `reports/corrective-021/` folders are created on your computer by these scripts and are not in the repository.

```sh
npm ci --ignore-scripts
npm run build
npm run verify
BSTACK_ALL_REPORT_DIR=reports/learning-030 node --disable-warning=ExperimentalWarning scripts/corrective-evaluate.mjs
npm pack --ignore-scripts
npm run package:extension
node scripts/package-smoke.mjs reports/learning-030/package-smoke.json
node scripts/upgrade-smoke.mjs reports/learning-030/upgrade-smoke.json
```

Use Node 24.13+ and Git. Tests/evaluations use disposable projects/private state. Package smoke tests install into temporary prefixes and invoke replay-shaped hooks; they do not establish trusted host/extension dispatch. For an offline registry environment, set `BSTACK_ALL_SMOKE_ZOD_TGZ` to a reviewed local tarball of pinned Zod 4.1.12. Receipts distinguish that provisioning from registry availability. No dependency lifecycle scripts are needed.

`npm run verify` compiles strict TypeScript, runs existing/new tests, fourteen advanced representative scenarios, detector development evaluation, six ordinary companion workflows and npm package checks. New report destinations are `reports/learning-030/`; old corrective reports remain unchanged. `scripts/corrective-evaluate.mjs` keeps its historical default for reproducibility; use the explicit report override above for new runs.

`package:extension` builds a standard local VSIX ZIP containing the thin native interface, current core, skills and pinned Zod. It uses Python's standard ZIP library rather than fetching a packager. No publication or account access occurs. `unzip -t` verifies archive structure; isolated core-protocol and API-mock tests do not certify actual VS Code UI. The failed isolated VS Code CLI installation attempts and exact manual procedure remain in the release evidence.

Original positive-defect audit fixtures remain under `reports/corrective-021/original`; their passing is not safety evidence. Existing historical application-dependent test bodies stay explicitly skipped with the prior ledger. New application-denial tests remain active. Archived schema-2/4 producer fixtures and reconstructed schema-1/3 paths retain byte-preservation assertions; schema-5-to-6 is additionally covered.

See [migration](learning-030/MIGRATION.md), [host gate](learning-030/HOST-VALIDATION.md) and [release report](learning-030/RELEASE.md). Do not run a benchmark that writes to an old report location when preparing new evidence. Do not commit, push or publish without separate authorisation.
