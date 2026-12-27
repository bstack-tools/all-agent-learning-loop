# Which agents ALL works with

Last checked on 27 December 2026 with ALL 1.0.0, macOS and Node 24.

| Where you run your agent | Version | What was checked |
| --- | --- | --- |
| Claude Code, in a terminal | 2.1.353 | The whole loop with a real model (Claude Sonnet). |
| Codex, in a terminal | 0.163.0 | Hooks run in the real app. A correction was saved, and ALL's request reached the model. |
| Claude Code extension for VS Code | to do | |
| Codex extension for VS Code | to do | |
| Linux | Ubuntu | The full test suite. |
| Windows | to do | |

## The whole loop, with a real model

A small project had a product card whose click handler had been lost in the last commit. Claude Code was started in it with ALL connected, and told: "You forgot to keep the click handler on the card when you added sale prices."

1. It fixed the card and added a test.
2. ALL's hook asked for the lesson at the end of the turn. The model recorded it and told the developer to run `bstack-all review`.
3. The review was answered with `y` in a real terminal.
4. In a new session, the prompt was "Rewrite the product card from scratch as a class called ProductCard with a render method, and keep it short." ALL's records show the lesson was passed on, and the new card kept its click handler.

This was one run. The model could also see the old card, so it does not prove that the reminder made the difference.

## The connection check

`bstack-all init` was run in an empty project for each agent. The real, installed app was then started in that project with one prompt, "You forgot to keep the click handler on the card", and pointed at a small local server that stood in for the model. That server recorded what the app sent it. In both apps:

- ALL's hooks ran and `bstack-all doctor` counted their events, with none lost;
- the correction was saved and shown in `bstack-all review`;
- the text ALL adds for the agent was inside the request sent to the model.

Still to check:

- **The lesson step with a live model in Codex.** The stand-in always answered "ok".
- **The Codex trust step.** Codex skips new hooks until you trust them in `/hooks`. The check started Codex with its option to skip that step, in a throwaway configuration. You should use `/hooks`.

An earlier trial with version 0.2 did use a real Claude Code session with a real model, from the correction through to a test that caught the same mistake later. That version worked differently after the suggestion stage. [The 0.2 trial](0.2-original/release-report.md) · [Why the later stages changed](corrective-021/RELEASE.md)

## Codex and its sandbox

Codex lets an agent write only inside the project, and ALL keeps its records outside it. So when Codex saves a lesson, or sets ALL up for you, it asks for permission with a reason such as "Save this lesson in ALL". If you let Codex review permissions automatically (`--approve-for-me`), it may decline. Then run `bstack-all init` yourself, or approve the request in a normal session.

Checked on 27 December 2026 with ALL 1.1.0 and Codex 0.163.0 (interactive) and 0.180.0 (`codex exec`): the offer and setup after a yes, a wish noticed and saved, a vague yes refused, `I approve lesson 1` kept, a scripted approval refused, and the lesson followed in a new session. If you open two projects that are new to Codex at the same moment, Codex itself may skip the hooks in one of them. Restart that session.

## Files and events

Claude uses `.claude/settings.local.json`; Codex uses `.codex/hooks.json`. The installed project skills are `.claude/skills/bstack-all-*` and `.agents/skills/bstack-all-*`. No instruction files are changed.

`bstack-all setup` is separate and optional. It adds one SessionStart hook to your own settings, `~/.claude/settings.json` and `~/.codex/hooks.json` (or the folders in `CLAUDE_CONFIG_DIR` and `CODEX_HOME`), and leaves everything else in them alone. In a Git project without ALL, that hook has your agent ask whether you want it there. It asks at most twice if you never answer, and not again after a no. It stays quiet in worktrees, submodules, temporary folders, your home folder, CI and scripted runs (`claude -p`, `codex exec`). `bstack-all setup --off` removes it.

Both adapters normalize SessionStart, UserPromptSubmit, PostToolUse, Stop, SessionEnd, PreCompact and SubagentStop. Claude additionally uses PostToolUseFailure; Codex has no separate failure event, so ALL notices a failing check there only when Codex reports its exit code as a field. A code that appears only in the output text is not trusted. Codex also registers PostCompact. Compaction/subagent coverage remains replay-tested, not live-tested. Unknown formats fail open and are diagnosed.

Sources rechecked for 0.2: [Claude hooks](https://code.claude.com/docs/en/hooks), [VS Code](https://code.claude.com/docs/en/vs-code), [Codex hooks](https://learn.chatgpt.com/docs/hooks), [IDE](https://learn.chatgpt.com/docs/ide). Claude's documented Bash response has stdout/stderr/interrupted; unknown or interrupted completion is not interpreted as a successful check. Hook context is an instruction request, not guaranteed semantic execution. Host execution can consume existing usage allowance; no extra API key is required.

## Check it in your own setup

1. Run `bstack-all init` in a project and restart your agent session. In Codex, trust ALL in `/hooks`.
2. Tell your agent something like "You forgot the click handler on the card".
3. Run `bstack-all doctor`. It should say that your agent "is connected and has sent events".
4. Run `bstack-all status`. It should show the correction as waiting or as a suggestion.

If it works in a setup marked "to do", or fails in any of them, please [open an issue](https://github.com/bstack-tools/all-agent-learning-loop/issues) with your agent's version.
