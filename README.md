<div align="center">

<picture>
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/media/readme/hero-mobile-dark.webp">
  <source media="(max-width: 600px)" srcset="docs/media/readme/hero-mobile-light.webp">
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/hero-dark.webp">
  <img src="docs/media/readme/hero-light.webp" width="100%" alt="Agent Learning Loop (ALL). Make every correction count. A smug clay elephant with a knot in its trunk. You tell it: you forgot the click handler. It keeps lesson 1: keep the click handler, approved by you.">
</picture>

<br>

**Agent Learning Loop (ALL) notices when you correct your coding agent, and turns it into a lesson your project keeps.**<br>
Keep using Claude Code or Codex as you do now. The more lessons you keep, the better your agent knows how you like to work.

<br>

[**Install**](#install) &nbsp;·&nbsp; [**How it works**](#correct-learn-approve-remind) &nbsp;·&nbsp; [**It learns you**](#the-more-you-use-it-the-better-it-fits-you) &nbsp;·&nbsp; [**Commands**](#everyday-commands) &nbsp;·&nbsp; [**Tests**](#tested-where-you-work)

<p>
  <a href="https://github.com/bstack-tools/all-agent-learning-loop/releases/latest"><img src="https://img.shields.io/github/v/release/bstack-tools/all-agent-learning-loop?style=flat&amp;color=5B2BD9&amp;label=release" alt="Latest release"></a>
  <a href="https://github.com/Brendan-Lim/homebrew-tap"><img src="https://img.shields.io/badge/Homebrew-bstack--all-FBB040?style=flat&amp;logo=homebrew&amp;logoColor=white" alt="Install with Homebrew"></a>
  <a href="docs/integrations.md"><img src="https://img.shields.io/badge/macOS_%2B_Linux-55677D?style=flat" alt="Runs on macOS and Linux"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/bstack-tools/all-agent-learning-loop?style=flat&amp;color=2ea44f" alt="MIT license"></a>
  <a href=".github/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/bstack-tools/all-agent-learning-loop/ci.yml?branch=main&amp;event=push&amp;style=flat&amp;label=tests&amp;logo=githubactions&amp;logoColor=white" alt="Test status on main"></a>
</p>

<sub>Free and open source &nbsp;·&nbsp; Runs on your computer &nbsp;·&nbsp; No extra API key &nbsp;·&nbsp; Never edits your code</sub>

</div>

<br>

<picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/media/readme/still-mobile-dark.webp">
  <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="docs/media/readme/still-mobile-light.webp">
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/media/readme/still-dark.webp">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/readme/still-light.webp">
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/media/readme/demo-mobile-dark.svg">
  <source media="(max-width: 600px)" srcset="docs/media/readme/demo-mobile-light.svg">
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/demo-dark.svg">
  <img src="docs/media/readme/demo-light.svg" width="100%" alt="Three steps. Correct: you tell Claude Code it forgot the click handler, it fixes the card, and ALL has a lesson to confirm. Approve: bstack-all review shows what went wrong and how it stays fixed, and you press y. Remind: in a new session you ask for the card to be rewritten, ALL reminds the agent, and the click handler stays.">
</picture>

<p align="center"><sub>A real run with Claude Code, shortened.</sub></p>

<br>

## You shouldn’t have to say it twice.

You tell your agent it forgot the click handler. It says sorry and puts it back. Next week, in a new session, it forgets again, because nothing from that conversation was kept.

**ALL (Agent Learning Loop) keeps it.** Your own agent writes down what went wrong and what keeps it fixed. You read it, press `y`, and the lesson stays with the project.

<br>

## Correct. Learn. Approve. Remind.

<picture>
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/media/readme/steps-mobile-dark.webp">
  <source media="(max-width: 600px)" srcset="docs/media/readme/steps-mobile-light.webp">
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/steps-dark.webp">
  <img src="docs/media/readme/steps-light.webp" width="100%" alt="Four steps, acted out by the elephant. Correct: you point out what your agent got wrong, and its trunk droops. Learn: it writes down what keeps it fixed, and curls its trunk. Approve: you say yes, the lesson is kept, and it ties a knot in its trunk. Remind: next time it matters, the lesson is there.">
</picture>

**1 · Correct.** Work as usual. When a prompt reads like a correction (“you forgot…”) or a wish (“I prefer…”, “always…”), or a test command keeps failing, ALL saves that excerpt on your computer.

**2 · Learn.** When your agent has finished your work, ALL asks it what went wrong and what keeps it fixed. This is the agent you already have open, so there is no extra API key. It uses a little of your normal allowance.

**3 · Approve.** Your agent shows you the lesson. Type `I approve lesson 1` to keep it, without leaving the chat. Or run `bstack-all review` to go through them one key at a time. Nothing is kept until you say so.

**4 · Remind.** When a later prompt touches the same thing, your agent gets the lesson. When it doesn’t, ALL stays quiet.

<details>
<summary><strong>See a full review, word for word</strong></summary>

<br>

```text
Suggestion 1 of 1

What you said
  You forgot to keep the click handler on the card when you added sale prices.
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
Not covered
  Keyboard activation is not covered.
Evidence it gave
  npm test: 3 tests, 3 passed, 0 failed
ALL has not run this itself, so check it as you would any change.

Is it fixed? [y] yes, keep the lesson  [n] no, reopen it  [q] quit  Enter to skip: y
Kept. Your agent will be reminded when a prompt touches this.
```

If the work is not done yet, you see a suggested change instead. Press `y` and ALL copies a task for you to paste to your agent.

</details>

<br>

## The more you use it, the better it fits you.

<picture>
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/media/readme/habits-mobile-dark.webp">
  <source media="(max-width: 600px)" srcset="docs/media/readme/habits-mobile-light.webp">
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/habits-dark.webp">
  <img src="docs/media/readme/habits-light.webp" width="100%" alt="Gets to know how you work. Every lesson you keep makes the next session smoother. The elephant, eyes closed and happy, next to three kept lessons: use pnpm, not npm; reuse the Button component; new pages go in app/.">
</picture>

Corrections aren’t only about bugs. They’re also how you like things done: which tools to use, what to reuse, where files go. Say “I prefer…” or “always…” and ALL notices that too. **Each lesson you keep teaches your agent a little more about working with you**, so you repeat yourself less and your workflow gets smoother as you go.

| You say it once | Later, you ask | Your agent is reminded |
| --- | --- | --- |
| “No, use pnpm to install packages here, not npm.” | “Install zod” | Use pnpm in this project |
| “You should have used the existing Button component.” | “Add a save button to the form” | Reuse the shared Button |
| “No, put new pages under app/, not pages/.” | “Make a pricing page” | New pages go in `app/` |
| “Always use British spelling in page copy.” | “Write the welcome email” | Use British spelling |

Each project keeps its own lessons, so habits from one don’t leak into another. `bstack-all lessons` shows what your agent has picked up so far.

<details>
<summary><strong>What approving in the chat looks like</strong></summary>

<br>

```text
ALL has a lesson for you:
- How you like it: Always use British spelling in page copy.
- When it applies: Writing or editing pages, headings, HTML, emails or other copy
To keep it, type: I approve lesson 1
To see it in full or turn it down, run: bstack-all review
```

Only those words, in your own message, count. ALL reads them itself, so your agent can’t approve a lesson by saying it, and “looks good” won’t do. If the lesson has changed since you saw it, its old number stops working.

Approve a suggestion the same way, and your agent gets the task straight away.

</details>

<br>

## Why use ALL

<table>
<tr>
<td width="50%" valign="top">
<b>Fix it once</b><br>
A correction helps the next session too, not only this one.
</td>
<td width="50%" valign="top">
<b>You have the last word</b><br>
Every lesson waits for your yes, in the chat or at a terminal. Changed your mind? <code>bstack-all forget</code> drops it.
</td>
</tr>
<tr>
<td valign="top">
<b>Quiet until it matters</b><br>
Reminders match the subject of your prompt. Common words don’t count, so unrelated prompts are left alone.
</td>
<td valign="top">
<b>Lessons with evidence</b><br>
Your agent says what it changed, what it tested and what it isn’t sure about, all on one screen.
</td>
</tr>
<tr>
<td valign="top">
<b>Works with the agent you have</b><br>
Connects to Claude Code and Codex through their own hooks. No new app and no extra account.
</td>
<td valign="top">
<b>Your files stay yours</b><br>
ALL never edits your code, <code>CLAUDE.md</code> or <code>AGENTS.md</code>. It adds only its own hooks and two skill files.
</td>
</tr>
</table>

<br>

## Install

**1.** Get ALL, on macOS or Linux:

```sh
brew install Brendan-Lim/tap/bstack-all
```

**2.** Switch it on, once per computer:

```sh
bstack-all setup
```

**3.** Restart your agent session. In Codex, also type `/hooks` and trust ALL.

That’s it. **In each new project, your agent asks if you want ALL there.** Say yes and it connects the project for you, then restart the session once more. Say no and it won’t ask there again.

Work as usual. When a lesson is ready, your agent shows it to you and tells you what to type.

<sub>Rather choose projects yourself? Skip step 2 and run `bstack-all init` in each one.</sub>

<sub>`init` connects Claude Code and Codex, whichever you have, and tells you which files it wrote. Add `--dry-run` to see them first, or `--agents claude-code` to connect only one.</sub>

<details>
<summary><strong>Install with npm</strong></summary>

<br>

You need **Node.js 24.13 or later** and Git.

```sh
npm install --global https://github.com/bstack-tools/all-agent-learning-loop/releases/download/v1.1.0/bstack-all-1.1.0.tgz
```

</details>

<details>
<summary><strong>Build it from source</strong></summary>

<br>

```sh
git clone https://github.com/bstack-tools/all-agent-learning-loop.git
cd all-agent-learning-loop
npm ci --ignore-scripts
npm run build
npm pack
npm install --global ./bstack-all-1.1.0.tgz
```

</details>

<details>
<summary><strong>Upgrade from 0.2</strong></summary>

<br>

Install 1.0 the same way, then run `bstack-all init` again in each project. Your earlier records are kept. The new version upgrades its database, and 0.2 cannot open it afterwards, so copy `~/.local/share/bstack-all` first if you may want to go back.

1.0 no longer writes safeguard files into your project. Your agent does that work instead, once you say yes. [Upgrade guide](docs/learning-030/MIGRATION.md)

</details>

<br>

## Everyday commands

| Command | What it does |
| --- | --- |
| `bstack-all setup` | Have your agent offer ALL in each new project. `--off` stops it |
| `bstack-all init` | Connect the project you are in |
| `bstack-all review` | Go through new lessons and suggestions |
| `bstack-all lessons` | See the lessons you have kept |
| `bstack-all forget 1` | Drop one, by its number in that list |
| `bstack-all status` | See what is waiting |
| `bstack-all learn --text "…"` | Note a correction yourself |
| `bstack-all pause` / `resume` | Stop noticing corrections, or start again |
| `bstack-all doctor` | Check the installation |
| `bstack-all uninstall` | Disconnect the project |

You get plain text at a terminal. Agents and scripts get short JSON. `bstack-all help advanced` lists everything else.

<br>

## Your project, your controls

- **It stays on your computer.** ALL makes no network or model calls and collects no telemetry. Records live outside your repository, in `~/.local/share/bstack-all`.
- **Your agent sees the corrections.** It reads them to write the lesson, so those excerpts go to your agent’s provider like the rest of your session.
- **Common secrets are removed before saving.** ALL filters well-known key and token formats. It does not recognise personal or confidential text.
- **Leave whenever you like.** `uninstall` removes ALL’s own files and keeps your records. `bstack-all privacy --delete --confirm` deletes a project’s records too.

[Privacy in detail](docs/privacy-security.md) · [Security policy](SECURITY.md)

<br>

## Tested where you work

| Where | What works |
| --- | --- |
| **Claude Code**, in a terminal | The whole loop with a real model: correction, fix, lesson, and the reminder in a new session |
| **Codex**, in a terminal | Hooks, saved corrections and ALL’s request to the model, in the real app |
| **macOS and Linux** | The full test suite, on every change |

In the repo’s own detection test, ALL catches **13 of 17 corrections with no false alarms** on 15 other messages. For anything it misses, use `bstack-all learn --text`.

**What’s next:** the lesson step with a live model in Codex, the VS Code extensions, and Windows. [How each check was done](docs/integrations.md)

<br>

## Open source

ALL is [MIT licensed](LICENSE) and written in TypeScript. It stores its records in Node’s built-in SQLite, has one dependency (Zod) and runs no background process. To check a change, run `npm ci --ignore-scripts` and `npm run verify`.

Using ALL in your daily work? [Tell us how it goes](https://github.com/bstack-tools/all-agent-learning-loop/issues).

[Workflow in detail](docs/workflow.md) · [Troubleshooting](docs/troubleshooting.md) · [Architecture](docs/architecture.md) · [Build and test](docs/building.md) · [Contribute](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

<br>

<div align="center">

<img src="docs/media/readme/allephant.webp" width="170" alt="The ALLephant, a clay elephant with a knot in its trunk.">

<sub>An elephant never forgets. This one tied a knot, to be sure.</sub><br>
<sub>Part of <a href="https://github.com/bstack-tools"><b>bstack</b></a> &nbsp;·&nbsp; Built by <a href="https://github.com/Brendan-Lim">Brendan Lim</a></sub>

</div>
