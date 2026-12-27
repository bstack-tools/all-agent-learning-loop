# Privacy and security boundaries

Read [SECURITY.md](../SECURITY.md). The current boundaries supersede pre-audit descriptions retained in `0.2-original/`.

Capture stores selected redacted excerpts (normally at most 2,048 characters), not whole conversation histories. Ordinary messages with no candidate signal retain no excerpt. Privacy policies control pause, retention and capacity; missed host dispatch cannot be observed. The correction gate is multilingual only for explicitly tested patterns and remains incomplete.

The optional `setup` hook runs in every project, but reads only the folder it starts in. It keeps no prompts and writes nothing to the project. To avoid asking twice, it remembers your answer under a hash of the folder's path.

Imports read only explicitly selected, bounded files. Imported excerpts are staged separately and **cannot be analysed or handed to any provider** in this release. Unknown historical authorisation is restricted, including legacy imported observations/evidence. Source timestamps are preserved when known; ingestion is separate, and unknown source age is not treated as a fresh event. Pruning uses source age (or unknown-age restriction) for staging. It does not delete original host histories. Read, retain, analyse and provider exposure are distinct permissions; only selected read/retention is implemented. Promotion, provider-specific authorisation and later consent revocation are unsupported because no historical analysis consent can currently be granted.

Common credential redaction does not remove personal, medical, commercial or proprietary information. Private state requires owned mode-700 directories and rejects symlinks. A bounded immutable-event spool handles contended SQLite stores; final event filenames are event identities, never reused queue slots. Producers fsync contents, atomically hard-link publication and fsync the directory. Recovery commits primary uniqueness before removing the same immutable event. Dead-producer complete temporary records recover; incomplete records generate possible-missed-event diagnostics. Concurrent overflow deletes only the publisher's own event and is visible. Transient in-flight quota excess and OS/storage failure prevent a universal zero-loss guarantee.

`pause` blocks capture/import/learning/execution/application. `uninstall` preserves project safeguards/history. Explicit repository data deletion includes spool, staging and budget/ownership state across enrolled worktrees and installs a deletion marker against in-flight cooperative writers. Re-enrolment explicitly clears that marker. Logical deletion cannot erase WAL/free pages, backups, OS caches or a hostile same-user writer.

The process provider runs authorised repository code with OS permissions. Snapshot HOME is a fresh temporary directory and credentials are excluded from its environment, but private control-plane paths and confidential files are not isolated from same-account absolute-path access. The optional experimental deprecated macOS profile permits outside reads. Strong sandboxing and unforgeable host consent remain unavailable; do not describe the software as a confidential-data sandbox or authenticated human-approval system.

Evidence and model output never grant execution, application, disclosure or persistent instruction authority. These deterministic checks and injection fixtures do not prove a hosted model will resist all prompt injection.

## 1.0.0 learning companion data

Schema 6 adds recommendation content/review status, engineering outcome summaries with evidence fingerprints and optional exact verification receipt digest, and notification/delivery fingerprints. No private conversation import, provider grant or historical-data promotion is introduced. Whole-incident historical restrictions apply to every new projection, task, notification and retrieval. Repository/worktree identity is checked before decisions.

Outcome records do not duplicate evidence excerpts. Evidence expiry/change makes support unavailable; summaries and audit still remain under the existing documented contract until explicit deletion. Dismiss/defer/reopen remain available without expired evidence; review/accept/complete remain evidence-gated. Repository privacy deletion removes the new tables' data as well as the original core records.

The VS Code interface uses the same private core and normal user settings, never another extension's private state. Explicit human views/task copy are separate from automatic agent context output; no text is automatically submitted to a provider. All automatic agent output retains the existing session/batch budgets. Operator review/acceptance are cooperative assertions, not authenticated permission tokens or semantic proof. A reviewed recommendation is not a verified safeguard. ALL application remains disabled.
