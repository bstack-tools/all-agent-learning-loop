# Troubleshooting and uninstallation

Start with `bstack all doctor --json`. It reports installed versions, repository enrolment, schema access, managed files and received hook-shaped payloads. It never marks an integration operational just because configuration exists. `doctor --probe` is a direct synthetic adapter check, not authenticated host dispatch.

| Symptom | Check / action |
| --- | --- |
| No candidates | Check the worktree is enrolled, capture is resumed and hooks are trusted/enabled in the host. Only strong corrections/recurring verification failures produce candidates; ordinary prompts are intentionally omitted. |
| Codex definitions absent | Trust the project layer, inspect `/hooks`, restart the session. ALL never writes trust databases or bypasses trust. A cloud/orchestrated environment may not run local command hooks. Use manual fallback. |
| No automatic analysis | Inspect `automaticAnalysis`, session/frequency/candidate limits and live leases. Stop recursion and active background work suppress continuation. A host may defer to the next prompt/start or deny the agent's commands. `learn --json` remains available. |
| Analysis offered but command says unenrolled | Use the exact quoted command prefix in the hook, including `--repo` and `--data`; don't mix default and custom state directories. |
| Older host | Upgrade through its normal installer or use `init --agents manual`; unsupported event names are not guessed. |
| Private directory permission error | Select an owner-only absolute directory outside Git, or inspect/fix its permissions yourself. ALL refuses public/shared state directories. |
| Unexpected secret validation | Remove credentials/control bytes from the structured decision/proposal. Common patterns are conservative and may reject benign token-like strings; do not disable checks to force persistence. |
| Database busy | Capture queues redacted events; later boundaries recover. Close conflicting operations and retry CLI commands. Queue capacity is bounded; overflow can drop capture. |
| Partial install or application | Rerun init/apply. Operation locks recover a dead PID. Exact previously prepared files can resume; conflicting contents remain untouched. Never remove a live operation's lock. |
| Unreadable lock | Inspect its PID/owner under the private `locks/` directory and confirm no operation is active before manually removing only that lock. ALL does not silently break unreadable locks. |
| Verification cannot provision project | The built-in snapshot runner doesn't install dependencies, export links/submodules, start remote services or reproduce every historical environment. Use a reviewed external verification workflow; label the evidence level honestly. |
| Safeguard passes broken implementation | Verification rejects it. Improve the observable behavioural assertion; never change the historical fixture solely to make the test appear effective. |
| Corrected commit fails | Fix the product/check/environment under normal review. Don't mark it verified or weaken established tests. |
| Apply refuses HEAD/dirty work | Preserve and commit your intended changes, then prepare/re-verify against the appropriate corrected commit. ALL never stashes/resets/deletes user work. |
| Test file missing from normal CI | Applying a new file doesn't register every framework/CI system. Review and wire it into existing verification explicitly; run its command directly meanwhile. |
| Node SQLite warning | Tested Node 24.13 exposes built-in SQLite as experimental. Hook commands suppress that warning only; the CLI warning is harmless. Do not use older Node lacking the API. |
| Browser scenario EPERM | The environment may prohibit localhost binds or Chrome execution. Run the reviewed fixture with the required local permissions, or report the browser check unexecuted. |
| Changed/missing safeguard | Audit flags content drift. Distinguish intentional requirement changes from product regressions using evidence, then review maintenance/retirement. |

For bounded diagnostics, launch a controlled host with `BSTACK_ALL_DEBUG=1`; capture failures write an explanatory stderr line but exit zero. Avoid exporting private raw diagnostics/transcripts. Unknown payloads fail open and may be skipped; supported fixtures are under `tests/` and `fixtures/`.

## Remove ALL

```sh
cd /path/to/enrolled/worktree
bstack all uninstall
```

Owned hook groups and unmodified installed skills are removed. Original host configuration is restored when untouched; unrelated later changes and user-edited skills are preserved. Approved repository safeguards remain usable independently. Restart active agents. Local incident history is retained.

For complete local history deletion, run `bstack all privacy --delete --confirm` **before** uninstall, or re-enrol in manual mode and delete. Deletion covers all enrolled worktrees sharing the repository identity, and reports logical-erasure limitations. Close sessions first. Unknown files and OS backups require separate user inspection.

If this package was installed globally with npm, remove the package separately:

```sh
npm uninstall --global @bstack/all
```

Use the same `--prefix` used at installation when applicable. Don't remove the package before its managed hook registrations are uninstalled; stale commands fail open at the host but create avoidable errors. No user auth, other plugins or unrelated bstack products are touched.
