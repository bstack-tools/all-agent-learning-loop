# Troubleshooting

Start with `bstack-all doctor`. Lines marked `!!` need attention.

| What you see | What to do |
| --- | --- |
| "is connected, but has sent nothing yet" | Restart your agent session. In Codex, type `/hooks` and trust ALL. |
| A correction was not noticed | ALL misses some. Note it yourself: `bstack-all learn --text "…"`. |
| "your agent has not looked at yet" stays | Ask your agent: "use the bstack-all-learn skill to look at what is waiting". If it was never a correction, press `n` in `bstack-all review`. |
| Your agent asks permission for ALL's commands | That is your agent's normal check. The commands save records outside your project and do not change your code. |
| A reminder is no longer useful | `bstack-all lessons`, then `bstack-all forget` and its number. |
| "Changed or missing" files | Run `bstack-all init` to put them back. |
| You typed "I approve lesson 3" and nothing was kept | Start the message with those words, and end them with a full stop, comma or new line if you add more. ALL answers every attempt, so no answer means its hook did not run: check `bstack-all doctor`. |
| "ALL cannot write to its records" | An agent sandbox is blocking it. In Codex, approve the request that says "Save this lesson in ALL". |
| "Interactive review requires a human terminal" | Run `bstack-all review` in a terminal window yourself, not through your agent or a pipe. |
| "Could not save that" during review | The suggestion changed or its evidence expired. Run review again. |
| 0.2 cannot open its records after an upgrade | 1.0 upgraded the database. Use 1.0, or restore your copy from before. |

## Advanced

- **Pending/investigating work:** `review` shows the next action. Agent confirmation is only a recommendation; exact operator semantic review is required before proposals. New evidence reopens scheduling eligibility; expired/abandoned claims recover with bounded backoff.
- **Environment blocked:** `environment --json` explains missing installed locked dependencies or unsupported workspace/browser/service/build/native inputs. Do not install arbitrary dependencies or grant lifecycle scripts to manufacture a green result.
- **Already covered / attribution unsupported:** No new intervention credit is available. Inspect existing coverage or use a separate reviewed workflow for unsupported categories.
- **Enforcement unknown or invalidated:** Historical evidence remains. Inspect runner/config/helper/dependency drift. A green npm command alone cannot restore specific execution assurance.
- **Needs revalidation:** A legacy receipt lacks policy-4 evidence. Nothing is deleted or strengthened during migration. See [migration guidance](corrective-021/MIGRATION.md).
- **Moved HEAD / dirty work:** Preserve and commit tracked work. `refresh ID` creates a new draft against committed HEAD; prior approval stays with the prior digest.
- **Context-budget-limited / exit 3:** Use fewer/paginated handles. Once exhausted, stop that batch/session. `--diagnostic-export` is an explicit human-only unbounded interface.
- **Possible missed events:** `doctor` reports bounded health diagnostics. Check spool/inbox capacity, ownership, symlinks, permissions and storage. Do not claim zero loss or manually retry on behalf of the host and report that as automatic recovery.

Host/UI trust and supported dispatch remain separate from installed configuration. No host trust bypass is supported.
