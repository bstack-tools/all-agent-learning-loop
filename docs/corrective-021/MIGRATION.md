# Policy and data migration

The 0.2.1 corrective candidate migrates schema 1–4 to schema 5 in one SQLite transaction. New tables track staged history, per-candidate scheduling and cumulative context. Older binaries refuse a schema newer than their support; stop sessions and make a filesystem-consistent backup before upgrading if rollback is needed. Use the same private `--data` directory. No live user database was opened for this implementation/test run.

Migration does not alter historical proposal JSON, digests, verification results, approval digests, incidents, audit rows or repository safeguards. A legacy `passed:true`, integration record or observed timestamp remains historical evidence, not current-policy assurance. Missing policy-4 evidence (including internal candidate-1 policy-2 and candidate-2 policy-3 receipts) computes as `needs-revalidation`. Legacy safeguards do not inflate current-policy metrics or automatic retrieval. Unapproved legacy confirmation additionally needs operator semantic review of the current analysis.

Actual producer fixtures cover schema 2 (archived 0.1 tarball) and schema 4 (audited implementation with a real synthetic verified/applied proposal). Their lineage is `fixtures/corrective-021/lineage.json`. Schema 1/3 paths are additionally tested using reconstructed predecessor layouts from those archives; those are identified as reconstructed, not separately retained live releases.

Upgrade/install procedures:

1. Stop cooperative ALL writers and back up private state if rollback matters.
2. Install the reviewed local tarball with dependency lifecycle scripts disabled. The package pins Zod 4.1.12. Registry access may be needed if it is not available locally; the recorded smoke test separately supplies an exact local Zod tarball because registry access returned HTTP 403.
3. Run `doctor`, inspect schema/health/config, then `review`. Re-init each enrolled worktree to update the bundled product instructions while preserving unrelated settings. Restart host sessions and use the host's normal trust flow.
4. Existing applied safeguards remain on disk. Do not delete or automatically rewrite them to fit new policy. A separately reviewed maintenance workflow must establish any additional evidence.
5. An unapplied stale proposal can use `refresh ID` after committing intended work. This creates a new draft and retains old exact contents, approval digest and verification history. Execution and approval do not transfer.
6. Legacy imported evidence is restricted from analysis. New imports are staged. No automatic provider promotion or historical-analysis consent grant exists in this release; therefore unknown/withdrawn consent cannot silently release content.

`approve`/`confirm-analysis` record operator assertions. They are not authenticated human identity and are unavailable as a malicious-same-user security boundary. No migration fabricates host-mediated consent.

Policy 4 disables ALL application regardless of legacy/current approval. Old applied files and records remain unchanged; `apply` rejects rather than replaying a journal or rewriting safeguards. Current new verification means historical detection evidence, with no future-preservation or application authority.
