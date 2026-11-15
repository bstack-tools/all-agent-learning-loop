# Daily workflow and CLI

After init, use your agent normally. ALL observes only enrolled worktrees through supported hooks. It saves bounded correction/failure evidence, not complete conversation history. Candidate detection is conservative and deterministic; it is not a semantic verdict. The current phrase matcher favours explicit English corrections and will miss indirect/non-English signals. Three related verification failures may produce a candidate, but no test failure becomes a permanent rule without analysis.

The default automatic analysis budget is one batch/session, three candidates, 6000 context characters, at least ten minutes between offers, a fifteen-minute lease and exponential backoff after expired leases. Stop continuation checks `stop_hook_active`, ignores running background work and never starts a background model. With continuation disabled, SessionStart/UserPromptSubmit can deliver pending work. No extra API key is needed, but the host session may consume its existing usage allowance. If permissions or a host do not allow the agent to follow the handoff, state remains pending; manual processing is available.

## One correction to one safeguard

1. User: “I explicitly required every review card to open supporting evidence. You forgot the click interaction.” Native UserPromptSubmit captures a redacted excerpt and records a candidate.
2. At a supported boundary the hook offers a bounded batch. The existing agent reads `bstack-all-learn`, the candidate, the original requirement and relevant source. It may dismiss a changed requirement or retain uncertainty instead of learning a rule.
3. The agent attaches evidence, then submits a schema-validated decision. A confirmed failure needs an established requirement, confidence ≥0.8 and distinct corroboration. Root-cause hypotheses stay hypotheses until supported.
4. The agent prepares a small new behavioural check locally as a proposal. The CLI stores new-file content, scope, rationale, alternatives and maintenance cost. It does not apply it.
5. Review the exact verification plan. Explicitly authorise the digest to execute broken/corrected snapshots and a separate unrelated baseline. Failure to reproduce, unexpected assertions, timeouts, mutated inputs or corrected failures reject verification.
6. Review verified proposal files and approve its exact digest. Apply creates files only, at the verified corrected HEAD, preserving existing work. Commit and register the check with the project's existing verification/CI through normal review.
7. A later agent receives a concise matching safeguard pointer when the files are present and unchanged. The check itself runs independently of ALL. Record detected/escaped recurrences only with evidence, and inspect drift during audit.

The reproducible browser version is `node --disable-warning=ExperimentalWarning scripts/demo-browser.mjs`. It uses real Chrome mouse input on server-generated HTML loaded into a controlled document. Browser rendering/click effects are real; agent messages and decisions are replay/supplied fixtures. Reports separate those claims.

## Manual fallback

```sh
bstack all learn --text 'I asked for the click interaction; you forgot it'
bstack all learn --json
bstack all schema --kind analysis --json
bstack all evidence INCIDENT_ID --file docs/requirements.md --kind requirement
bstack all evidence INCIDENT_ID --file src/card.ts --kind source
bstack all learn --input /tmp/decision.json
bstack all schema --kind proposal --json
bstack all propose --input /tmp/proposal.json
bstack all review --json
```

Use `/bstack-all-learn` in Claude Code or `$bstack-all-learn` in Codex to request semantic processing. The skill reads schemas rather than guessing output fields. A hook supplies an exact quoted command prefix including Node, the installed CLI, worktree and custom data directory. Use that prefix for every follow-up operation if `bstack` is not on PATH or custom storage is selected.

## Review and maintenance

```sh
bstack all incident INCIDENT_ID show
bstack all incident INCIDENT_ID similar
bstack all incident INCIDENT_ID investigate --reason 'Need the original requirement'
bstack all incident INCIDENT_ID dismiss --reason 'This was an intentional preference change'
bstack all incident INCIDENT_ID defer --hours 24
bstack all merge DUPLICATE_ID TARGET_ID --reason 'Same scope and supported underlying failure'
bstack all incident INCIDENT_ID monitor --reason 'Verified safeguard is in normal checks'
bstack all incident INCIDENT_ID retire --reason 'Reviewed requirement was intentionally removed'
bstack all audit --json
bstack all metrics --json
```

Revise a local unapproved draft with `bstack all propose --input /tmp/revised.json --id OLD_PROPOSAL_ID`. The old draft is archived with lineage; verification and approval do not carry over. Investigating or dismissing an unapproved proposed incident retires that draft.

Merge retains both incident identities and an audit record; it does not invent recurrence. Different confirmed scopes/root causes require investigation. Retirement affects the local record; executable files stay in the repository until separately reviewed. No safeguard is retired solely because it is old or no failures were observed.

Observed outcomes are explicit:

```sh
bstack all outcome INCIDENT_ID --kind known-encounter --evidence EVIDENCE_ID --opportunity regression-2026-11-15
bstack all outcome INCIDENT_ID --kind detected --evidence EVIDENCE_ID --opportunity regression-2026-11-15
```

Kinds: `known-encounter`, `detected`, `prevented`, `escaped`, `user-intervention`, `clean-opportunity`. Evidence must already be linked to that incident. Replaying the same kind/opportunity is idempotent. Only `known-encounter` increments observed recurrence and reopens a resolved incident. A failing test establishes detection, not that a bug was prevented from shipping. `prevented` is a user-supplied claim to inspect, not automatically inferred effectiveness.

Metrics report incident/proposal states, outcomes, analysis offers, verification outcomes and bounded hook timings. Relevant opportunity coverage is unknown, so recurrence rate is `null`. Review time and maintenance burden are not fully measured in this release.

## Explicit historical import

No history scanning happens automatically. Select one known file and a format:

```sh
bstack all import --agent claude-code --format claude-jsonl-v1 --file /absolute/path/to/selected-session.jsonl
bstack all import --agent codex --format codex-rollout-v1 --file /absolute/path/to/selected-rollout.jsonl
```

Experimental parsers accept only recognised user-text records and workspace metadata; unknown records are skipped. `host-events-v1` accepts documented JSONL hook payload fixtures. Each import is bounded to 4 MiB/10000 records, validates cwd against the enrolled worktree and is idempotent for the same records. No account directory enumeration, unrelated workspace reading or native-memory migration occurs. Import proves parsing, never live compatibility.
