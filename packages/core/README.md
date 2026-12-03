# FormPath core

Private development artifact for isolated package verification. Not published.
See the repository docs/PACKAGES.md for the current API and compatibility limits.

Experimental answer drafts: `exportDraft`, `importDraft` and `restoreDraft` validate
versioned envelopes, report explicit migration results and reuse guarded navigation.
Hidden answers are retained. Drafts do not restore receipts or submission attempts;
see the repository's `docs/drafts.md` for the contract and integration limits.

Experimental submission recovery: `exportSubmissionAttempt` and
`importSubmissionAttempt` preserve a validated immutable key/payload across reload
as unknown. They never restore success or automatically retry. Storage and consent
remain application-owned; see `docs/SUBMISSIONS.md` for the write-ahead protocol.
