# bstack ALL 0.3.0 — Learning Companion

ALL remembers engineering corrections, preserves evidence and offers concise recommendations inside your existing coding-agent workflow. Keep using Claude Code or Codex normally. Review useful suggestions, authorise any engineering work through your agent's ordinary permissions, and record the evidence afterwards.

**Local engineering candidate, unpublished. ALL application remains disabled for every proposal, approval and legacy resume path. A recommendation grants no execution authority.** Historical experiments cannot establish arbitrary future safeguard preservation, current enforcement or prevention. Native official-extension dispatch still requires the [manual host validation](docs/learning-030/HOST-VALIDATION.md); core/replay tests are not proof of extension compatibility.

## Install locally

Use Node.js 24.13+ (Node 24.13 is tested). From this source directory:

```sh
npm ci --ignore-scripts
npm run build
npm run verify
npm pack --ignore-scripts
npm install --global --ignore-scripts ./bstack-all-0.3.0.tgz
```

The package pins Zod 4.1.12. A registry/cache connection is required if it is unavailable locally. Installation never needs dependency lifecycle scripts. No global installation was performed for this release; package smoke tests use isolated temporary prefixes.

In the project you want ALL to remember:

```sh
bstack-all init --agents claude-code,codex
bstack-all doctor
bstack-all review --json
```

`init` explicitly edits only owned workspace hook/skill files and enrols private state outside the repository. Inspect its `--dry-run` first if desired. Use `--agents manual` when native integration is unavailable. Trust hooks using each host's supported controls, then restart the agent session. Configuration alone does not establish hook health or host trust. No hook trust is changed by ALL.

For the native interface, install `bstack-all-companion-0.3.0.vsix` through VS Code's **Extensions: Install from VSIX**. Set `bstackAll.nodePath` in **User Settings** to the absolute output of `which node`. Set `bstackAll.dataDirectory` only if you use a custom private core state location. The extension bundles the same core and pinned Zod, requires a trusted local workspace and never installs hooks, executes engineering tasks, accesses another extension's private state or applies safeguards. [Extension instructions](docs/learning-030/VS-CODE.md) are also included inside the VSIX.

Before upgrading existing state, read the [schema-6 migration guide](docs/learning-030/MIGRATION.md). Stop cooperative writers and take a consistent backup if rollback matters. Re-init owned skills/hooks explicitly to update instructions. Existing historical receipts and restricted data remain intact; older binaries refuse the newer schema.

## Daily learning

At appropriate task boundaries, existing native hooks offer bounded candidate analysis to your coding agent. It may record a **provisional recommendation** with supporting evidence, expected behaviour, scope, hypotheses, prevention mechanism, rationale, uncertainty, maintenance burden and next action. You need not confirm each uncertain candidate. Failed/ignored analysis remains visible and recoverable.

Use **ALL: Review Learning** in VS Code or `bstack-all review --json` as the primary queue. It includes candidates, investigations, actionable recommendations, completed learning, history, pending consequential decisions and unsupported operations. Results are paged; `--offset N` reads the next page. Low-level diagnostics and historical verification remain available.

A useful recommendation can be copied/opened as plain task text. Paste it into the official agent session and explicitly authorise the engineering task there. ALL does not dispatch it. The agent implements and tests it through normal repository permissions and review. Acceptance in ALL records an operator assertion; it neither executes work nor confirms semantic truth.

The agent can attach relevant reviewed files/logs and record an engineering outcome. Supplied evidence remains labelled supplied until exact operator review. Completed learning requires retained reviewed evidence. Documentation/workflow lessons, missing commits, unsupported dependencies and projects without tests do not need an advanced intervention proposal. Existing adequate protection can resolve as **no new intervention needed**.

The native interface uses VS Code information messages at startup/focus/save boundaries. The core also offers notifications through supported prompt-hook additional context. Text is rendered deterministically without model calls. Related suggestions are batched; unchanged/zero-findings messages are suppressed. Pause, deferral and agent context/analysis budgets remain enforced. Notifications cannot guarantee host delivery or compliance.

```sh
bstack-all learn --text 'You forgot the required interaction'
bstack-all learn --json
bstack-all schema --kind recommendation --json
bstack-all recommend --input recommendation.json --json
bstack-all recommendation REC_ID task --offset 0 --json
bstack-all pause
bstack-all resume
```

Exact operator review/resolution commands require current digests and reasons. The [workflow guide](docs/workflow.md) shows the full sequence and evidence levels. Only existing evidence/provenance-gated semantic confirmation can promote an incident into confirmed knowledge. Reviewed recommendations and completed external engineering are separate statuses.

## Evidence and limits

Evidence levels distinguish provisional model suggestions, supplied engineering evidence, operator-reviewed external evidence, independently executed representative fixtures and independently executed historical experiments. A supplied test log is not a reproduced experiment. A fixture is not the original failure history. Historical verification stays optional and requires explicit authorisation of exact snapshot commands. ALL never automatically installs dependencies or authorises repository work.

The corrective cycle's original audit, two failed candidates, adverse reproductions and restricted third-candidate verdict remain under `reports/corrective-021/` and [corrective documentation](docs/corrective-021/RELEASE.md). The [0.3.0 release report](docs/learning-030/RELEASE.md), [dogfood report](docs/learning-030/DOGFOOD.md), [workflow evaluation](docs/learning-030/EVALUATION.md) and independent reports distinguish software evidence from native UI/host results. First-candidate 0.3 findings are retained too.

Capture uses SQLite plus a bounded private immutable-event fallback; this is not a universal zero-loss guarantee. Repository/worktree isolation, evidence provenance, retention, staged historical imports, semantic uncertainty and shared agent output budgets remain in force. Operator assertions do not authenticate human identity against same-user code. The process verifier is not a confidential-data sandbox. See [SECURITY.md](SECURITY.md).

No production readiness, reduced recurrence, productivity improvement or superiority over existing products is established. Real trusted official-extension workflows, real human effort and longitudinal comparisons remain separate acceptance gates.

Uninstall owned integration with `bstack-all uninstall`; private data and existing safeguards are retained. Use the explicit core privacy deletion workflow to remove repository data. Nothing is committed, pushed or published by installation or this release preparation.
