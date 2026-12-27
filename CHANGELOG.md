# Changelog

## 1.1.0

### New

- **Your agent offers ALL in each new project.** Run `bstack-all setup` once per computer. Say yes and your agent connects the project for you. Say no and it does not ask there again. `bstack-all setup --off` stops it.
- **ALL notices wishes, not only corrections.** "I prefer…", "Always…", "Never…", "Don't use…", "Stop adding…" and "From now on…" can become lessons too, with nothing to fix or test. A limit on one task, such as "don't commit yet", is left alone.
- **Approve without leaving the chat.** Your agent shows the lesson and its number. Type `I approve lesson 1` in your own message to keep it. Approve a suggestion the same way and your agent gets the task. `bstack-all review` still works as before.

### Fixed

- **In Codex, lessons are saved again.** Codex's sandbox blocked ALL from writing its records. Your agent now asks for permission, with the reason "Save this lesson in ALL".
- `bstack-all --version` and `--help` work in a folder where Git does not.
- A folder that is only called `.git` no longer stops ALL from working in the folders beside it.

## 1.0.1

### Fixed

- **`bstack-all learn --text` works with any wording.** Text that ALL would not have noticed by itself, such as "Always use British spelling", was saved without its words, so your agent could not make a lesson of it.
- When a save fails, for example on a full disk, ALL now shows the real reason.

## 1.0.0

The first full release. ALL now keeps lessons instead of writing test files into your project. Your agent does the work, and you confirm the result.

### New

- **Lessons and suggestions.** Your agent records what went wrong, what should happen and what keeps it fixed. If it has already fixed the problem, you get the finished lesson to confirm. If not, you get a suggested change.
- **One-key review.** `bstack-all review` shows one suggestion at a time and takes y, n, l or q. Saying yes to a suggestion copies a task to paste to your agent. You can also drop anything that was never a correction.
- **Results.** Your agent reports back with evidence, and you say whether it is fixed.
- **Reminders.** A confirmed lesson is given to your agent when a later prompt touches the same thing. Common words do not count, so unrelated prompts stay quiet.
- **`bstack-all lessons` and `bstack-all forget`** show what you have kept, and drop what you no longer want.
- **Plain text at a terminal.** `init`, `status`, `doctor` and the other everyday commands answer in words. Agents, scripts and `--json` still get JSON.
- **A VS Code panel** (preview), built from source.
- **Install with Homebrew:** `brew install Brendan-Lim/tap/bstack-all`.

### Changed

- **ALL no longer writes safeguards into your project**, including ones approved in 0.2. A review found that a new test could switch off older checks in cases ALL had not tried, so passing its checks was not enough to call a file safe. [The full finding](docs/corrective-021/RELEASE.md)
- Running a proposed test against old and new commits is now optional, under `bstack-all review --advanced --interactive`.
- Imported chat history is stored but never sent to an agent.
- The npm package contains only the guides you need to use ALL.

### Fixed

- Corrections are no longer lost when two agent sessions write at the same moment. They wait in a queue and are saved afterwards.
- Work that an agent started looking at and dropped becomes available again.
- Everything ALL adds to an agent's context now counts towards one limit per session.
- Running `init` again keeps the agents you chose, and hooks keep working after a Homebrew upgrade.
- You can delete a project's records after `uninstall`.

### Upgrading

Run `bstack-all init` again in each project. The database is upgraded and 0.2 cannot open it afterwards. [Upgrade guide](docs/learning-030/MIGRATION.md)

## 0.2.0-rc.1 — 2026-11-16

First tagged GitHub prerelease. Includes a downloadable npm tarball, SHA-256 checksum and [release notes](docs/releases/v0.2.0-rc.1.md). CLI and package versions match the prerelease tag.

### Daily workflow

- Interactive batched review with separate verification authorisation and exact-content approval/application decisions.
- Reviewed small edits to existing files, including constrained verification integration changes, with exact original hashes and conflict detection.
- Separate safeguard stages for verified, applied, integrated and observed checks; drift invalidates current integration claims.
- Broader deterministic correction signals and relevance-aware delivery across tasks within a session.
- A unique `bstack-all` executable and optional independent `bstack` namespace dispatcher.
- An optional experimental macOS execution provider, with outside reads explicitly allowed.

### Verification

The recorded release-candidate evidence includes 65 passing software tests, fourteen deterministic replay scenarios, installation/upgrade/uninstall checks and an independent review. A complete controlled Claude CLI trial generated and verified a real boundary test, applied it after separate user approval, and detected a later deliberately introduced recurrence.

Trusted Codex dispatch and the official VS Code integrations remain blocked on host/UI trust verification. Correction detection has known misses; long-term productivity and recurrence reduction have not been measured. [Release report](docs/release-report.md)

## 0.1.0 — early release candidate

Established native hook adapters, local incident/evidence storage, bounded semantic handoff through an existing agent, immutable add-only proposals, explicit historical verification and approval, and reversible project integration. [Archived report](docs/0.1.0/release-report.md)
