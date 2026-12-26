# Which agents ALL works with

Last checked on 27 December 2026 with ALL 0.3.0, macOS and Node 24.

| Where you run your agent | Version | What was checked |
| --- | --- | --- |
| Claude Code, in a terminal | 2.1.353 | Hooks run in the real app. A correction was saved, and ALL's request reached the model. |
| Codex, in a terminal | 0.163.0 | The same. |
| Claude Code extension for VS Code | not checked | |
| Codex extension for VS Code | not checked | |
| Linux and Windows | not checked | |

## How the check was done

`bstack-all init` was run in an empty project for each agent. The real, installed app was then started in that project with one prompt, "You forgot to keep the click handler on the card", and pointed at a small local server that stood in for the model. That server recorded what the app sent it. In both apps:

- ALL's hooks ran and `bstack-all doctor` counted their events, with none lost;
- the correction was saved and shown in `bstack-all review`;
- the text ALL adds for the agent was inside the request sent to the model.

What this does not show:

- **How a real model responds.** The stand-in always answered "ok", so it never wrote a suggestion.
- **The Codex trust step.** Codex skips new hooks until you trust them in `/hooks`. The check started Codex with its option to skip that step, in a throwaway configuration. You should use `/hooks`.

An earlier trial with version 0.2 did use a real Claude Code session with a real model, from the correction through to a test that caught the same mistake later. That version worked differently after the suggestion stage. [The 0.2 trial](0.2-original/release-report.md) · [Why the later stages changed](corrective-021/RELEASE.md)

## Files and events

Claude uses `.claude/settings.local.json`; Codex uses `.codex/hooks.json`. The installed project skills are `.claude/skills/bstack-all-*` and `.agents/skills/bstack-all-*`. No global agent settings or instruction files are overwritten.

Both adapters normalize SessionStart, UserPromptSubmit, PostToolUse, Stop, SessionEnd, PreCompact and SubagentStop. Claude additionally uses PostToolUseFailure; Codex derives failures from supported PostToolUse output and also registers PostCompact. Compaction/subagent coverage remains replay-tested, not live-tested. Unknown formats fail open and are diagnosed.

Sources rechecked for 0.2: [Claude hooks](https://code.claude.com/docs/en/hooks), [VS Code](https://code.claude.com/docs/en/vs-code), [Codex hooks](https://learn.chatgpt.com/docs/hooks), [IDE](https://learn.chatgpt.com/docs/ide). Claude's documented Bash response has stdout/stderr/interrupted; unknown or interrupted completion is not interpreted as a successful check. Hook context is an instruction request, not guaranteed semantic execution. Host execution can consume existing usage allowance; no extra API key is required.

## Check it in your own setup

1. Run `bstack-all init` in a project and restart your agent session. In Codex, trust ALL in `/hooks`.
2. Tell your agent something like "You forgot the click handler on the card".
3. Run `bstack-all doctor`. It should say that your agent "is connected and has sent events".
4. Run `bstack-all status`. It should show the correction as waiting or as a suggestion.

If it works in a setup marked "not checked", or fails in any of them, please [open an issue](https://github.com/bstack-tools/all-agent-learning-loop/issues) with your agent's version.
