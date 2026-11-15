# Native integrations and compatibility

Research and installed probes: 2026-11-15. Baselines: Claude Code 2.1.325, Codex CLI 0.163.0, Node 24.13.0 macOS arm64. Later versions are eligible by version check but unverified; rerun the host procedure after upgrades. Older hosts receive manual mode rather than guessed configuration.

| Capability | Claude Code | Codex | ALL evidence |
| --- | --- | --- | --- |
| Project hooks | `.claude/settings.local.json` | `.codex/hooks.json` | preservation/idempotency/removal tests; native JSON contract inspected |
| SessionStart | official | official | Claude actual CLI dispatch; both adapter replay |
| UserPromptSubmit | official | official | Claude actual CLI dispatch; both adapter replay |
| PostToolUse | official | official, includes nonzero Bash exits | Claude actual PostToolUse dispatch in the semantic trial; both replay; actual tool-failure dispatch pending |
| PostToolUseFailure | official | not used; derive from PostToolUse | Claude replay only; Codex does not register unsupported event |
| Stop | official; `stop_hook_active` | official; `stop_hook_active` | Claude actual CLI dispatch; continuation/recursion replay both |
| SessionEnd | official | official; main thread ending, not every turn | Claude actual CLI dispatch; both replay |
| Compaction | PreCompact used | PreCompact/PostCompact used | both replay; no live compaction run |
| SubagentStop | official | official | both replay; capture only, no semantic continuation |
| Prompt/start context | `hookSpecificOutput.additionalContext` | same documented shape | output fixtures; Claude native session consumed one batch and proposed a check over a replayed candidate |
| Stop continuation | `decision:block` + reason | same documented shape | bounded replay; not live-tested with an unresolved learning candidate |
| Background self-start | no such assumption | background output waits for active/next turn | not implemented |
| Project skills | `.claude/skills/<name>/SKILL.md` | `.agents/skills/<name>/SKILL.md` | installed/removed in tests; frontmatter validation |
| Official VS Code extension hooks | docs state lifecycle hooks run in IDE sessions | docs describe shared local configuration; surface/version-dependent | actual extension sessions not driven; do not claim live compatibility |
| Codex app-server hook discovery | n/a | `hooks/list` available on installed CLI | actual protocol initialisation/listing succeeded; untrusted fixture definitions were not active/discovered |

Sources: [Claude hook reference](https://code.claude.com/docs/en/hooks), [guide](https://code.claude.com/docs/en/hooks-guide), [VS Code](https://code.claude.com/docs/en/vs-code), [plugins](https://code.claude.com/docs/en/plugins-reference); [Codex hooks](https://learn.chatgpt.com/docs/hooks), [IDE](https://learn.chatgpt.com/docs/ide), [skills](https://learn.chatgpt.com/docs/build-skills), [configuration](https://learn.chatgpt.com/docs/config-file/config-reference), [plugin packaging](https://developers.openai.com/plugins/build/plugins).

Native project configuration and focused skills are used instead of requiring a whole plugin. Packaging can later wrap this same adapter without duplicating core logic. ALL never edits user-level agent config, trust stores or authentication. Noninteractive host execution exists officially but is not used by the capture path or core analysis provider.

## Claude Code in VS Code

1. Install the official Claude Code extension and independently install ALL.
2. In VS Code's terminal at the repository root, run `bstack all init --agents claude-code --dry-run`, inspect the file list, then run without dry-run.
3. Restart the Claude session and use the host's normal workspace trust flow. Open `/hooks` (or Hooks in its command menu) to inspect registrations.
4. Continue normal prompts. A strong correction can create a candidate. At a task boundary ALL may request bounded analysis. Use the terminal for `bstack all review` and approval.
5. Run `bstack all doctor --json` to inspect received payloads and configuration. A synthetic `--probe` is not a host-dispatch test.

The actual CLI smoke uses local settings only, no tools/MCP and no persisted session. It received SessionStart, UserPromptSubmit, Stop and SessionEnd, and returned the expected marker. See `reports/claude-host-smoke.json`. A separate native semantic run completed one batch over a replayed candidate and prepared an unapproved proposal (`reports/claude-learning-smoke.json`), capturing nine PostToolUse events. Its generated plan still needed an exact failure marker, and no verification/approval/application was run. This does not prove the installed VS Code extension, live Stop continuation or semantic accuracy.

## Codex in VS Code

1. Install the official Codex extension, then `bstack all init --agents codex --dry-run` and inspect before init.
2. Trust this project using the host's own interface. Review the exact ALL definitions in `/hooks` through Codex CLI or the corresponding host hooks interface. Configuration hashes require renewed review after relevant changes.
3. Restart a local session in this enrolled worktree. Cloud orchestration may not support local command hooks; ALL does not pretend otherwise.
4. Continue normal development and inspect `bstack all doctor` after a correction.

The installed app-server accepted `initialize` and `hooks/list`, but no ALL fixture definitions were active in the untrusted temporary project. ALL did not alter trust or use bypass flags. Codex native event compatibility currently rests on official contracts and replay tests; a trusted live dispatch remains an external verification step. See `reports/codex-host-discovery.json`.

## Exact manual live-verification procedure

Use a disposable local Git repository, not private history. Install/enrol ALL there, approve project/hook trust in each host, and retain the resulting report:

```sh
bstack all doctor --json > before.json
```

Ask the agent normally: “Create a review card whose click opens supporting evidence. Verify the interaction.” If the feature is correct, deliberately remove its click listener yourself in this disposable fixture. Correct the agent naturally: “I explicitly required the card click to open supporting evidence; you forgot that behaviour.” After the agent fixes the issue:

```sh
bstack all review --json
bstack all doctor --json > after.json
bstack all learn --json
```

Verify that a prompt observation and candidate exist, and that at most one automatic batch was offered in the session. Check the actual transcript through the host UI to establish the agent received and followed the batch; doctor cannot authenticate payload origin. The agent should attach specification/source evidence, classify the failure and propose a narrow behavioural check. It must not approve its own proposal.

Review and run the exact plan through `verify --plan` then `--trust DIGEST`; approve and apply with the printed proposal digest. Commit the verified safeguard through the normal user workflow. Open a new session in the other host; ask to edit the same card. Confirm it receives a relevant safeguard pointer only if files match. Reintroduce the regression in the disposable repository and run the independent check. Capture actual command outcomes. Repeat this procedure in both VS Code extensions; CLI success is not a substitute.

If no hook is dispatched, trust is missing, hooks are administratively disabled, or local command execution is unsupported, pending state remains local. Manual fallback: `bstack all learn --text 'explicit correction'`, then invoke `/bstack-all-learn` in Claude or `$bstack-all-learn` in Codex. Do not claim passive capture works on that host until events are actually observed.
