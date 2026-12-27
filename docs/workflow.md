# How the workflow works

## For you

1. **Correct your agent as usual.** ALL saves prompts that read like a correction or a lasting wish ("I prefer…", "Always…", "Don't use…"), and test commands that keep failing. A limit on one task, such as "don't commit yet", is left alone.
2. **Your agent writes it down.** When it finishes a turn, ALL asks it to record the lesson, or to suggest a change if the problem is not fixed yet. An agent can ignore this, so a correction may wait for a later turn. `bstack-all status` shows what is waiting.
3. **Approve it in the chat, or run `bstack-all review`.** Your agent shows the lesson and its number. Type `I approve lesson 3` at the start of your own message to keep it. In review, for a finished lesson, read the evidence and check the change, then press `y` to keep it or `n` to reopen it.
4. **For a suggested change**, press `y` to do it, `n` if it is not useful or `l` to see it again tomorrow. `y` copies a task to paste to your agent. ALL does not send it. In the chat, `I approve suggestion 4` hands your agent the task at once. Run review again when your agent has reported back.
5. **For something that was never a correction**, press `n` to drop it.

`bstack-all lessons` lists what you have kept, and `bstack-all forget 1` drops the first one.

Review needs a real terminal. Piped input is refused, so a script or an agent cannot answer for you by accident.

In the chat, ALL's own hook reads your message. The words must start it, and must name the lesson or suggestion. The number belongs to exactly the text you were shown: if that changes, the number stops working. There is no command that approves this way, what your agent writes does not count, and scripted sessions (`claude -p`, `codex exec`) and agents started by another agent are refused. Your agent could show you the text wrongly, so ALL repeats what it kept, and `bstack-all forget` drops it.

Neither is a security boundary: any program running as you could still change ALL's records.

The rest of this page is the detailed version, for agents, scripts and anyone changing ALL. In it, `review --json` is the queue that agents read, one item per page. Follow `nextOffset` for the next one.

## What an agent runs

| Step | Command |
| --- | --- |
| Read what was saved | `learn --batch ID --json` |
| Record a lesson or a suggestion | `lesson INCIDENT_ID --input FILE --json` |
| Get the text and number to show the developer | `show SUGGESTION_ID --json` |
| Report on a suggestion later | `report SUGGESTION_ID --input FILE --json` |
| Dismiss something that was not a correction | `incident INCIDENT_ID dismiss --reason TEXT --json` |

The `bstack-all-learn` skill shows the file format. `lesson` and `report` save the same records as the separate commands below, with the same limits: the evidence is the agent's own, and it counts only after you confirm it.

## The separate commands

1. The agent reads bounded `learn --batch ID --json`, related evidence and the installed bstack-all-learn skill. It writes `recommend --input FILE --json`. Provisional recommendations need no immediate operator confirmation. False candidates can use the existing semantic analysis dismissal; unresolved investigations remain visible.
2. Inspect the recommendation/evidence. `recommendation ID show --offset N --json` and `task --offset N --json` return contiguous plain text pages. Copy/open task in VS Code is an explicit human action; plain text has no executable link or automatic agent dispatch.
3. The developer separately authorises the coding agent to perform the task through ordinary permissions/review. Optional `recommendation ID accept --digest SHA --reason TEXT` records that operator assertion and executes nothing. It does not semantically confirm the incident. An ignored task remains open; accepted work remains pending until resolved.
4. The coding agent implements and tests the separately authorised change normally. ALL does not apply files, run project commands or grant permissions. No historical commits, supported environment or formal test suite is required for this ordinary workflow.
5. Attach supplied evidence with `evidence INCIDENT --file PATH --kind review` (or source/reproduction), preserving source hash and a redacted bounded excerpt. Then `engineering-outcome --input FILE --json` with recommendationId, summary, evidenceIds, result (`improved`, `already-addressed`, `inconclusive`, `unsuccessful`) and limitations. Model text and supplied logs remain supplied evidence.
6. Explicit operator `review-outcome OUTCOME --digest SHA --reason TEXT` records review of the exact retained evidence. `recommendation ID review --digest SHA --reason TEXT` reviews the suggestion. `complete` resolves with reviewed improvement evidence; `no-change` requires reviewed already-addressed evidence. Neither creates a verified safeguard, an independently reproduced execution, current enforcement, prevention or recurrence claim. Review is a cooperative operator assertion, not authenticated human identity.

An example recommendation input:

```json
{
  "incidentId": "inc_REPLACE",
  "failure": "Required card interaction leaves the evidence panel closed",
  "evidenceIds": ["ev_REPLACE"],
  "expectedBehaviour": "Click opens the evidence panel",
  "scope": {"kind": "repository", "target": "REPLACE_REPOSITORY_ID"},
  "rootCauseHypotheses": ["Interaction coverage may be missing"],
  "preventionMechanism": "Add a focused interaction check if existing coverage is inadequate",
  "rationale": "Exercise the public behaviour mentioned in the correction",
  "uncertainty": "Existing tests and root cause still need review",
  "maintenanceBurden": "One small public interaction assertion",
  "nextAction": "Review existing checks and separately authorise ordinary agent engineering"
}
```

Do not copy example IDs. Scope is limited to the current task, subsystem or repository. Global/preference/technology propagation is disabled. A recommendation contains advice, not executable proposal files or shell commands.

## Recovery and review

Dismiss, defer (1–720 hours), or reopen using the exact digest and a reason. These non-promoting dispositions remain available if original evidence expires. Promotion, engineering acceptance and completion require retained supporting evidence. Reopening resets recommendation review to provisional; changing its content does not reuse old outcome evidence or operator review. Prior versions remain in audit records.

Do not add redundant protection when reviewed evidence shows an adequate safeguard already exists. Record the evidence and choose no-change. Inconclusive/unsuccessful results stay unresolved. Recommendations are excluded from repeat candidate-analysis offers, while the recommendation itself remains recoverable in review. Deferred/accepted/ignored suggestions are not hidden by expired analysis leases.

Consequential semantic confirmation still uses existing `learn --input` and `confirm-analysis INCIDENT --digest SHA` with distinct evidence and user-statement provenance. Recommendation review never bypasses that gate. Confirmed root causes and historical provider analysis remain unsupported.

## Assurance levels

| Level | Meaning |
| --- | --- |
| Provisional recommendation | Model/agent suggestion citing retained evidence; relevance and causes unproved |
| Supplied evidence | Stored engineering report/log/source references; execution not reproduced by ALL |
| Reviewed external | Exact operator review of retained supplied evidence; still external execution |
| Independently reproduced fixture | Applicable policy-4 engine receipt, exact receipt hash, explicitly representative fixture |
| Independently reproduced historical | Applicable policy-4 engine receipt labelled original historical state; original-history provenance is still a submitted claim to review |
| Evidence unavailable | Supporting content changed, expired, was lost, or no longer matches its bound recommendation |

New outcomes bind the recommendation digest, evidence fingerprints and optional exact verification receipt digest. Missing/stale/changed verification loses independent credit; review of external evidence remains distinguishable. Full arbitrary future preservation is never inferred. Existing original receipt bytes and approval records are preserved.

Automatic agent output remains character-bounded and cumulative by session/batch, including hooks. Native UI views are explicit human inspection, paged to the configured per-response limit; they do not consume an agent's cumulative analysis budget. No UI content is automatically injected into another extension. Explicit long task copy/open is human inspection, analogous to terminal review, and carries no authority.
