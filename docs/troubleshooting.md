# Corrective troubleshooting

- **Pending/investigating work:** `review` shows the next action. Agent confirmation is only a recommendation; exact operator semantic review is required before proposals. New evidence reopens scheduling eligibility; expired/abandoned claims recover with bounded backoff.
- **Environment blocked:** `environment --json` explains missing installed locked dependencies or unsupported workspace/browser/service/build/native inputs. Do not install arbitrary dependencies or grant lifecycle scripts to manufacture a green result.
- **Already covered / attribution unsupported:** No new intervention credit is available. Inspect existing coverage or use a separate reviewed workflow for unsupported categories.
- **Enforcement unknown or invalidated:** Historical evidence remains. Inspect runner/config/helper/dependency drift. A green npm command alone cannot restore specific execution assurance.
- **Needs revalidation:** A legacy receipt lacks policy-4 evidence. Nothing is deleted or strengthened during migration. See [migration guidance](corrective-021/MIGRATION.md).
- **Moved HEAD / dirty work:** Preserve and commit tracked work. `refresh ID` creates a new draft against committed HEAD; prior approval stays with the prior digest.
- **Context-budget-limited / exit 3:** Use fewer/paginated handles. Once exhausted, stop that batch/session. `--diagnostic-export` is an explicit human-only unbounded interface.
- **Possible missed events:** `doctor` reports bounded health diagnostics. Check spool/inbox capacity, ownership, symlinks, permissions and storage. Do not claim zero loss or manually retry on behalf of the host and report that as automatic recovery.

Host/UI trust and supported dispatch remain separate from installed configuration. No host trust bypass is supported.
