# Privacy, permissions and security

ALL capture and deterministic processing are local. They make no network/model requests and contain no telemetry. Supported host analysis is a request to the user's existing Claude/Codex session: that host can transmit the context under its own account, permission and data-handling model. Local-first capture does not make a hosted agent local.

## What is stored

Default directory: `${XDG_DATA_HOME:-$HOME/.local/share}/bstack-all`. Override with `BSTACK_ALL_HOME` or the global `--data /absolute/private/path` option. State must be outside the enrolled repository. Folders require user ownership/mode 700; the database and private files use mode 600. Installation preserves existing project configuration, including sensitive original bytes, in an owner-only installation journal. These backups are private data too.

Stored observations include agent/event/session/repository identity, bounded selected evidence, schema/adapter versions and sensitivity metadata. Ordinary prompt text and arbitrary shell output are omitted. Strong correction excerpts and relevant failed-verification command/output excerpts are redacted and bounded. Explicit file evidence, semantic decisions, review rationales, proposals and verification logs may contain private project information. Raw complete transcripts are never persisted by default.

Common private-key blocks, bearer credentials, token formats, key/value secrets, credential URLs and terminal controls are filtered. Structured analysis/proposal strings that appear secret-bearing are rejected before persistence, preserving command semantics rather than silently changing executable arguments. Redaction is imperfect, and false positives are possible. Don't attach authentication files, environment dumps or unnecessary identifiers. Sensitive conventional evidence paths are refused. Local filesystem permissions do not encrypt data at rest.

## Controls and retention

```sh
bstack all pause
bstack all privacy --json
bstack all privacy --prune
bstack all privacy --delete --confirm
```

Pause stops normal capture and automatic learning for this worktree. A local control file preserves that choice when the DB is busy. Close active agent sessions before deletion to avoid an in-flight hook racing removal. `privacy --delete --confirm` applies to **all enrolled worktrees sharing this physical repository**, uninstalls owned integration in each, removes known private backups/queue records/verification artifacts and deletes repository database records. Approved repository safeguards remain. Unknown artifacts are preserved to avoid deleting user files. Logical deletion cannot guarantee forensic erasure of SQLite free pages/WAL, OS snapshots, backups or previously exported reports.

Default retention is 30 days for bounded observation/evidence excerpts. `privacy --prune` and `audit` expire those excerpts while retaining IDs/fingerprints and lineage. This does **not** erase descriptions copied into semantic analysis, proposals or audit records; use repository deletion to remove all local history. Automatic timed whole-history deletion is not implemented. Review private storage and exported files appropriately.

To change policy, save a complete config JSON based on the `config` object returned by `privacy --json`, edit it, then:

```sh
bstack all privacy --config /tmp/all-config.json
```

Configuration fields: `paused`, `automaticAnalysis`, `stopContinuation`, `minIntervalMs`, `perSessionLimit`, `candidateLimit`, `contextChars`, `retentionDays`, `queueLimit`. Schemas reject unknown fields and out-of-bound values. Set `automaticAnalysis:false` for capture/manual processing only, or `stopContinuation:false` for prompt/start handoff only. Cross-project propagation is disabled; no configuration flag silently enables it.

## Authority boundaries

Captured text, external docs, source files, tool output and model proposals are untrusted evidence. They never become commands or grant approval. Schemas and narrow state transitions prevent some invalid conclusions, but cannot prove semantic truth. The agent skill explicitly separates requirements, hypotheses and observed facts. Human review is required for consequential repository changes.

A proposal is stored locally before execution/application. Verification resolves exact commits and prints commands/digest; `verify --trust DIGEST` explicitly authorises that plan. `approve --digest DIGEST` records approval of exact contents after effective executable verification. ALL cannot authenticate whether a CLI call came from a human or another same-account process; host permissions and operator judgment remain part of this boundary. It does not bypass host trust, approvals, quotas or authentication.

Automatic apply creates distinct new ordinary files only. It refuses existing tests/files, hidden configuration, AGENTS/CLAUDE instructions, package manifests, dependencies and other sensitive paths. Existing CI/lint/architecture edits stay in the host's explicitly reviewed workflow. Initial built-in approval does not falsely turn prose-only guidance into executable verification.

## Execution isolation

Historical code and check commands are executable content. Verification snapshots isolate files from the user's worktree, not operating-system capabilities. Execution uses argv arrays, minimal environment, a temporary HOME, bounded output/time and process-group cleanup. It does not install dependencies or execute from hooks. Tracked inputs and safeguard files must remain unchanged after each run phase. Snapshots reject symlinks/submodules and enforce size limits.

A malicious approved script can still read other OS-accessible files, connect to the network, modify external paths, escape a process group or deceive a check between observation boundaries. A hard deadline bounds ALL's wait, not every detached descendant's lifetime. Use an appropriate external OS/container sandbox for untrusted code. ALL does not claim to provide one.

Path checks reject traversal and project-controlled symlinks; reads use no-follow opens, and atomic writes fsync before rename. Local checks reduce accidental races but cannot defeat a malicious process with the same user permissions performing rename/symlink attacks between checks. No same-user tamper-proof audit or cryptographic human approval is claimed.
