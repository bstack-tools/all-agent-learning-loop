# Independent architecture/security review

2026-11-15. A separate read-only review agent inspected source and independently reproduced defects in disposable fixtures. This is an engineering review, not a formal security audit.

Fixed findings and regression coverage:

- Re-init then uninstall could lose unrelated settings added after first install. Restoration now derives the user baseline when intervening edits exist.
- Verification could accept a safeguard that rewrote implementation inputs. Snapshot input hashes are checked after every phase.
- Repository deletion could retain another worktree's private original-config backup. Deletion now enumerates all enrolled worktrees and removes known state in each.
- Custom --data/--repo handoffs were unusable with a bare command. Hook offers include an exact quoted CLI prefix.
- Structured semantic/proposal metadata could persist common secrets. Recursive validation rejects such values before storage.
- A detached child could hold inherited pipes beyond a command timeout. A hard deadline now bounds waiting and closes streams.
- A dead apply process could strand a lock. Owner-aware stale lock recovery and exact partial-file resume are tested.
- Queue fairness, capacity and file-slot reuse/cleanup had concurrency races. Follow-up review reproduced the races. The final implementation removes file slots and uses an independent SQLite inbox.

The reviewer independently ran the final targeted capture/review suite: 20/20 passed at that checkpoint, and reported no remaining release-blocking queue finding. Subsequent software verification includes the same tests plus a regression for an unfinished early analysis offer receiving only one Stop continuation.

Five material remaining limits:

1. Trusted Codex dispatch and actual VS Code sessions remain unverified; Claude CLI coverage is narrower than all supported events.
2. Semantic classification, root-cause quality and false learning need blinded real-data evaluation; supplied replay judgments are not accuracy evidence.
3. Verification is not a security sandbox; same-user CLI calls cannot authenticate human approval, and detached descendants may escape process-group cleanup.
4. Automatic application is add-only; existing tests, CI, dependencies, architecture edits and complex historical environments require manual work.
5. Safeguards need normal project enforcement, and recurrence/review burden need longitudinal measurement. No denominator or comparative superiority is established.

The initial live semantic experiment left a replayed candidate pending despite a valid host exit. That result was retained as `claude-learning-initial.json`, led to a bounded continuation fix and is not reported as successful learning.

The repeated native Claude semantic trial completed one batch and prepared an unapproved proposal over the replay-origin fixture. Its generated expected-failure text still needed revision; the plan was not executed or labelled verified. The exact-output schema guidance and immutable draft-revision path were improved with regressions.

Final delta review: the independent reviewer reran 19/19 relevant tests and found no material approval, recursion or state-integrity defect in the bounded continuation, draft revision and investigation changes. Integration/effectiveness limits remain.
