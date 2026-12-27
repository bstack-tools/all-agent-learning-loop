# bstack ALL Learning Companion (local 0.3.0)

Native VS Code interface to the existing ALL core. Local package only; unpublished.

Install Node.js 24.13 or later and the local VSIX using **Extensions: Install from VSIX**. In User Settings set `bstackAll.nodePath` to the absolute Node executable (`which node`). If needed, set `bstackAll.dataDirectory` to your existing private ALL data directory outside the repository. The default Node path is `/usr/local/bin/node`; Apple Silicon Homebrew commonly uses `/opt/homebrew/bin/node`. The Node runtime is not bundled. Executable/state settings from a workspace are ignored.

Enrol the selected project with the normal core installation workflow (`bstack-all init --agents claude-code,codex` or `--agents manual`). The interface never enrols, installs hooks, trusts hooks, edits a repository, runs tests, or dispatches tasks automatically. Use the official agent extensions and their native trust/permissions controls. See `docs/learning-030/HOST-VALIDATION.md` in the core source delivery.

Commands:

- **ALL: Workspace and Hook Health** — enrolment, pause, configured-file integrity and capture diagnostics. Hook-shaped payloads do not authenticate native dispatch. Hook trust is unknown to ALL.
- **ALL: Review Learning** — one paginated queue of candidates, investigations, recommendations, completed learning, history, pending decisions and advanced historical evidence. Inspect evidence in a plain text editor. Copy/open a suggested task, review, accept as a separately authorised task, dismiss, defer or reopen. To confirm a result and keep its lesson, run `bstack-all review` in a terminal.
- **ALL: Pause Learning / Resume Learning** — the existing core pause control.

The status item reports pending recommendations. On editor startup/focus/save, a concise native information message batches newly actionable recommendations; unchanged suggestions are acknowledged and suppressed. Ignored suggestions remain in review. Paused work produces no learning notifications. No model is called to render text. Multi-root workspaces use an explicit folder picker for commands and have no automatic notifications.

Copy/open creates plain text only, with the approval boundary included. Paste the task in the normal coding-agent session and explicitly authorise it there. ALL does not call another extension's private APIs or state. An acceptance record is an operator assertion, not an authenticated permission token. Advanced verification remains an optional terminal workflow; the interface only inspects its historical evidence.

The bundled core uses schema 6. Back up state consistently before upgrade if rollback matters. Old binaries reject this newer schema. Prior records and application restrictions remain intact. Repository data deletion uses the core privacy command and removes new learning data too. Read-only native views are explicit human inspection, paged to the configured response character limit. They do not spend an agent's cumulative analysis allowance; automatic agent hook output retains that existing allowance. Copying a long suggested task is an explicit human action and does not silently inject it into a model session.

Validation distinguishes core protocol tests, native API mocks, isolated VSIX installation, real UI interaction and trusted agent dispatch. A packaged extension alone does not establish compatibility with an actual agent session. No production-readiness, reduced recurrence or product-superiority claim is made.
