# Independent review — 0.2

A separate read-only reviewer inspected the current implementation and reproduced defects only in disposable fixtures. It did not touch the retained live proposal or provide any live authorisation.

Consequential findings fixed:

- Arbitrary standalone commands could fabricate integration. Receipts now bind an actual declared normal command/hash on both immutable snapshots; drift invalidates them.
- Shell suffixes could mask old checks, and purpose relabelling could remove baseline assertions. Supported extensions are structurally restricted and known verification artifacts are protected regardless of purpose.
- A write between preflight and replacement could be overwritten; existing executable modes could be lost. Originals are rechecked immediately and at atomic replacement, with original mode preserved. Same-user final-gap races remain an explicit OS limitation.
- Large histories were parsed/hashed before relevance scoring. A bounded metadata index now selects relevant candidates first; populated-store measurements are retained separately.
- Interrupted/unknown completion could become a success receipt. Completion inference is now conservative.
- Inbox recovery could omit enforcement/recurrence effects. It now applies the same idempotent effects outside the primary insert transaction.
- New executable/wrapper self-failures could re-enter learning; rejected CLI verification could return success. Both have regressions and fixes.

The reviewer independently reran the final targeted suite in a fresh Node process: **39/39 passed**, with no remaining release-blocking finding in those deltas. The full repository suite and package/upgrade checks are reported separately. A subsequent small CLI guard also prevents interactive review from executing while paused, preserving the existing pause policy.

Limits: host/UI trust gaps, explicitly allowed outside reads in the optional deprecated Seatbelt policy, same-user approval authenticity, supported Node/npm integration scope and unmeasured longitudinal/semantic-quality outcomes remain. This is an engineering review, not a formal security audit or proof against malicious code.
