# Troubleshooting

Start with `bstack-all doctor --json`. It reports installed versions, registration health, schema access, received payloads and bounded capture diagnostics. A synthetic `--probe` or a config file is not native dispatch evidence.

| Symptom | Action |
| --- | --- |
| `bstack` disappeared after upgrade | 0.2 owns `bstack-all`. Use it directly or explicitly install the non-overwriting dispatcher; see migration-0.2.md. Never overwrite another namespace owner. |
| No Codex capture | Review project/hook trust through the host's `/hooks` UI and restart. ALL does not write trust databases or bypass review. Actual UI verification is blocked in this release evidence. |
| No candidate | Check enrolment/pause/trust and diagnostics. Not every correction is detected; indirect and non-English wording remains incomplete. Ordinary debugging does not need a permanent rule. |
| No automatic analysis | Check session/frequency limits and leases. Stop continuation is bounded and may be suppressed for recursion/background work. Pending work can wait for a future prompt/start; manual `learn` remains available. |
| Handoff says not enrolled | Use the exact quoted prefix from the hook, including `--repo` and `--data`. Don't mix custom and default storage. |
| Review prints JSON instead of asking | Redirected/non-TTY sessions never grant consent. Use a real terminal and `review --interactive`; keep `--json` for diagnostics. |
| Review shows an ineffective check | Broken/fixed verification must produce the exact literal assertion marker. Revise the unapproved draft with `propose --input FILE --id OLD_ID`; approval never carries over. |
| Verification exits nonzero with result JSON | Rejected verification is a failure even when a JSON report exists. Inspect `passed`, individual runs and reason; never approve it merely because output was generated. |
| Integration rejected | The normal command must bind to an actual declared package test/check/verify script or supported declared Node runner. A standalone new test is insufficient. Other runners need an adapter/manual evidence path, not a fabricated integrated status. |
| Applied but not integrated | Inspect discovery and include the normal command in reviewed verification. Running a standalone test once does not register it with every project's normal checks. |
| Integration drifted | The check or its normal-command declaration changed. Investigate product/specification drift before revising; don't weaken an established test for a green run. |
| Existing edit refused | Supply exact original content/hash and purpose. Tests/known checks require additive preservation; package changes must preserve old commands and unrelated settings. Broad rewrites/dependencies/auth/hidden configuration remain excluded. |
| Apply refuses dirty work | Preserve and commit intended changes, then re-verify against the intended corrected commit. ALL never resets/stashes user work. Matching journaled partial writes can resume; conflicts remain untouched. |
| Database busy/inbox full | Capture is bounded and may skip if both stores are busy/full. Later boundaries recover accepted inbox events idempotently, including enforcement effects. Diagnostics are best effort, not a complete lost-event count. |
| Old database version | Run init after upgrading to migrate schema 2/3→4 and backfill bounded metadata before restarting hooks. Old 0.1 code cannot open schema 4. |
| Secret/path/symlink refusal | Remove credentials/control bytes from proposals; keep state outside the repository in a private owner-only folder. Don't disable protections to force persistence. |
| Seatbelt refused or aborted | It is optional, macOS-only, Node-entrypoint-only and never falls back. Nested sandboxing may be denied by an outer environment. The delivered narrow policy allows outside reads; use stronger external isolation when required. |
| Review time looks high | `interactive-review-ms` includes command waits and user think time, not just reading. Simulated tests do not establish human review efficiency. |
| Hook version changed | Current adapter version 2 still reads compatible version 1 observations. Unknown host formats are skipped, not guessed. Upgrade/trust validation may be necessary after host changes. |

`BSTACK_ALL_DEBUG=1` enables concise fail-open stderr diagnostics. Avoid exporting raw private history or account configuration. No unrelated directories are scanned automatically.

## Remove

Stop agent sessions, then run `bstack-all uninstall` in each enrolled worktree before removing the npm package. User changes and approved repository safeguards remain. `privacy --delete --confirm` removes known local history across that physical repository's enrolled worktrees; use it before uninstall if desired. Deletion is logical, not forensic.

```sh
bstack-all uninstall
npm uninstall --global @bstack/all
```

The standalone namespace dispatcher intentionally remains independent of product uninstall. Remove it only when appropriate and exactly owned: `bstack-all namespace remove --bin-dir /your/bin` before uninstalling the last ALL package, or inspect/remove the exact known standalone file separately. Don't delete another product's command.
