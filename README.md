<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/hero-dark.svg">
  <img src="docs/media/readme/hero-light.svg" width="100%" alt="bstack ALL: turn corrections into lessons. Agent Learning Loop for coding agents.">
</picture>

**ALL notices when you correct your coding agent, and helps the fix last.**<br>
Keep using Claude Code or Codex as you do now. Say yes to the lessons worth keeping, and your agent is reminded of them later.

[**Install**](#install) &nbsp;·&nbsp; [**See it work**](#one-correction-start-to-finish) &nbsp;·&nbsp; [**What is tested**](#what-is-tested)

[![Node.js 24.13+](https://img.shields.io/badge/Node.js-24.13%2B-397548?style=flat)](package.json)
[![MIT license](https://img.shields.io/badge/license-MIT-397548?style=flat)](LICENSE)
[![Early release](https://img.shields.io/badge/status-early_release-b66d26?style=flat)](#what-is-tested)

<sub>Runs on your computer · Uses the agent you already have · Never edits your code</sub>

</div>

<br>

## A correction should leave something useful behind

You tell your agent it forgot the click handler. It says sorry and puts it back. Next week, in a new session, it forgets again, because nothing from that conversation was kept.

ALL (**Agent Learning Loop**) keeps it. It records the correction, has your own agent write down what went wrong and what keeps it fixed, and shows you the result. If you say yes, the lesson stays with the project.

## Correct. Review. Keep.

```mermaid
flowchart LR
    A[You correct your agent] --> B[ALL notes it]
    B --> C[Your agent fixes it and writes the lesson]
    C --> D{You review}
    D -->|yes| G[Reminder on related prompts]
    D -->|no| H[Dropped]
```

1. **You work as usual.** When a prompt reads like a correction ("you forgot…"), or a test command fails, ALL saves that excerpt on your computer.
2. **Your agent writes down the lesson.** When it has finished your work, ALL asks it what went wrong and what keeps it fixed. If the fix is not done yet, it suggests one instead. This uses the agent you already have open: no extra API key, but some of its normal allowance.
3. **You decide.** `bstack-all review` shows one at a time, with one key for each answer. Nothing is kept until you say so.
4. **The lesson stays.** ALL reminds your agent when a later prompt touches the same thing, and stays quiet when it does not.

## One correction, start to finish

This is a real run with Claude Code on a small demo project. We told it:

> You forgot to keep the click handler on the card when you added sale prices.

It fixed the card, added a test, and ended with: *"ALL has a lesson for you to confirm. Run: bstack-all review"*. That shows:

```text
What went wrong
  The card click handler (onClick calling onOpen with the product id) was
  dropped from card() when sale prices were added.
What should happen
  Clicking a card calls onOpen with the product id, so the details panel
  opens.
How it stays fixed
  card.test.js now clicks a card and checks onOpen receives the product id.
  Keep that test passing when card() changes.
Not certain
  Keyboard activation and other components were not checked.
What your agent reports
  Restored the onOpen parameter and onClick handler in card.js, and added
  tests for the click handler and the sale price text.
Evidence it gave
  npm test: 3 tests, 3 passed, 0 failed
ALL has not run this itself, so check it as you would any change.

Is it fixed? [y] yes, keep the lesson  [n] no, reopen it  [q] quit  Enter to skip: y
Kept. Your agent will be reminded when a prompt touches this.
```

Then, in a new session, we asked for the card to be rewritten from scratch. ALL passed on the lesson, and the new card kept its click handler.

If the work is not done yet, you see a suggested change instead. Press `y` and ALL copies a task for you to paste to your agent. It does not send the task or change any code itself.

## Install

You need **Node.js 24.13 or later** and Git.

```sh
npm install --global https://github.com/bstack-tools/all-agent-learning-loop/releases/download/v0.3.0/bstack-all-0.3.0.tgz
```

Then, in the project you want it to learn from:

```sh
bstack-all init
```

This connects ALL to Claude Code and Codex, whichever you have, and tells you which files it wrote. Add `--dry-run` to see them first, or `--agents claude-code` to connect only one.

**Restart your agent session** so that it picks up the hooks. In Codex, also type `/hooks` and trust ALL, because Codex skips new hooks until you do.

<details>
<summary><b>Build it from source</b></summary>

```sh
git clone https://github.com/bstack-tools/all-agent-learning-loop.git
cd all-agent-learning-loop
npm ci --ignore-scripts
npm run build
npm pack
npm install --global ./bstack-all-0.3.0.tgz
```

</details>

<details>
<summary><b>Upgrade from 0.2</b></summary>

Install 0.3 the same way, then run `bstack-all init` again in each project. Your earlier records are kept. The new version upgrades its database, and 0.2 cannot open it afterwards, so copy `~/.local/share/bstack-all` first if you may want to go back.

0.3 no longer writes safeguard files into your project. Your agent does that work instead, once you say yes. [Upgrade guide](docs/learning-030/MIGRATION.md)

</details>

## Everyday commands

| Command | What it does |
| --- | --- |
| `bstack-all review` | Go through new lessons and suggestions |
| `bstack-all lessons` | See the lessons you have kept |
| `bstack-all forget 1` | Drop one, by its number in that list |
| `bstack-all status` | See what is waiting |
| `bstack-all learn --text "…"` | Note a correction yourself |
| `bstack-all pause` / `resume` | Stop noticing corrections, or start again |
| `bstack-all doctor` | Check the installation |
| `bstack-all uninstall` | Disconnect the project |

At a terminal you get plain text. Agents and scripts get JSON, kept short so that it does not fill up your agent's context. `bstack-all help advanced` lists everything else.

## Your project, your controls

- **It stays on your computer.** ALL makes no network or model calls and collects no telemetry. Records live outside your repository, in `~/.local/share/bstack-all`.
- **Your agent does see corrections.** It has to read them to write a suggestion, so those excerpts go to your agent's provider like the rest of your session.
- **It never edits your code.** It adds only its own hooks and two skill files, and leaves your `CLAUDE.md` and `AGENTS.md` alone.
- **Secrets are filtered, not guaranteed.** Common key and token formats are removed before saving. Personal or confidential text is not detected.
- **You can leave at any time.** `uninstall` removes ALL's own files and keeps your records. `bstack-all privacy --delete --confirm` deletes a project's records.

[Privacy in detail](docs/privacy-security.md) · [Security policy](SECURITY.md)

## What is tested

ALL is an early release, used mostly on macOS.

| | State |
| --- | --- |
| Claude Code (terminal) | The whole loop, with a real model: correction, fix, lesson, and the reminder in a new session. |
| Codex (terminal) | The hooks run in the real app and ALL's request reaches the model. A stand-in model was used, so the lesson step is not tried yet. |
| Claude Code and Codex inside VS Code | Not tried yet |
| Linux | Automated tests pass. Not tried with a real agent yet. |
| Windows | Not tried yet |

The Claude Code check was a single run on a small project. It shows that the loop works, not how often it helps. [How each check was done](docs/integrations.md)

ALL also misses some corrections. On a made-up set of 40 messages it caught 19 of 22 corrections and raised one false alarm. When it misses one, use `bstack-all learn --text`.

Nobody has measured yet whether ALL makes agents repeat fewer mistakes. If you try it, [tell us what happened](https://github.com/bstack-tools/all-agent-learning-loop/issues).

## Open source

ALL is [MIT licensed](LICENSE) and written in TypeScript. It stores its records in Node's built-in SQLite, has one dependency (Zod) and runs no background process.

```sh
npm ci --ignore-scripts
npm run verify
```

[Workflow in detail](docs/workflow.md) · [Troubleshooting](docs/troubleshooting.md) · [Architecture](docs/architecture.md) · [Build and test](docs/building.md) · [Contribute](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

<br>

<div align="center"><sub>Part of <a href="https://github.com/bstack-tools">bstack</a>, small tools for working with coding agents.</sub></div>
