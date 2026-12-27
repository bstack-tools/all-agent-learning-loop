# Installation and schema-6 migration

Short version: copy your records folder (`~/.local/share/bstack-all`) if you may want to go back, install 1.0, then run `bstack-all init` again in each project and restart your agent session. The rest of this page is the detail.

Use Node 24.13+ and the reviewed `bstack-all-1.1.0.tgz`. Install with dependency lifecycle scripts disabled. Zod 4.1.12 is pinned. If registry access is unavailable, provide a reviewed offline copy; smoke receipts identify that provisioning separately from registry availability.

Stop cooperative ALL sessions/writers and take a filesystem-consistent private-state backup before upgrade if rollback is needed. Keep the same private `--data` directory, outside the repository, owned by you with mode 700. Never copy live private state into a source repository. No live user state was opened or migrated during development.

Schema 6 adds recommendations, immutable engineering outcome records and notification/delivery fingerprints in one migration transaction. All pre-existing proposal JSON/digests, approvals, verification receipts, audit rows and historical status bytes remain unchanged. Existing automatic import/provider restrictions and application denial remain in force. No old record is promoted into a recommendation automatically. Earlier binaries reject schema 6; rollback requires restoring a consistent backup rather than changing PRAGMA manually.

Run `bstack-all doctor`, inspect schema/health, then `review --json`. Explicitly rerun `init` with the same adapters to update owned workspace skills/hooks; user edits and pause configuration remain preserved. Changing adapters still requires the existing uninstall/reinstall flow. Restart agent sessions and review any changed hook definitions using native host trust controls. ALL cannot change host trust.

Install the local VSIX using VS Code's **Extensions: Install from VSIX**. Set the absolute Node path and any custom private state directory in User Settings. The VSIX bundles this core and Zod without dependency provisioning, but not Node. It uses the same schema and enrolments. It never enrols workspaces, writes safeguards, executes tests or talks to another extension's private state.

`uninstall` disables/removes owned hook/skill integration and keeps private learning data, receipts and existing safeguards. The explicit `privacy --delete --confirm` workflow removes repository recommendations, outcomes, notification state and prior core records across enrolled worktrees; logical deletion is not forensic erasure. Retention erases evidence excerpts, invalidating unsupported completion/retrieval assurance; summaries/audit remain under the existing documented retention contract until deletion.

The corrective migration guide remains authoritative for schema-1–5 lineage and archived fixtures: [0.2.1 migration](../corrective-021/MIGRATION.md). Schema-5-to-6 and archived schema-2/4 paths are exercised in the regression suite; historical receipt bytes are compared directly.
