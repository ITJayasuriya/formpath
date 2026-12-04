# FormPath react

Private development artifact for isolated package verification. Not published.
See the repository docs/PACKAGES.md for the current API and compatibility limits.

The tested peers are React 19.3.1 and React Hook Form 7.92.0. `useFlow` owns its
RHF instance; send controlled answer events rather than maintaining a second
answer store. Read-only `interaction` exposes dirty/touched state. Core owns
validation and active-payload projection. See repository `docs/RHF.md` for the
composition contract and its current limits.

Experimental `createBrowserDraftStore` is opt-in after consent/hydration. Pass browser
storage and Web Locks explicitly; writes compare revisions, return conflicts and
preserve deletion tombstones. No automatic restoration or persistence is enabled.
See the repository's `docs/drafts.md` before integrating. Answer drafts are
separate from durable submission attempts.

`useFlow().restore(envelope, migrate?)` validates before replacing RHF answers and
interaction state, then opens the guarded destination with heading focus. Failed
imports preserve current input. Call only after explicit restoration consent; it
does not read storage, save a draft or restore a successful submission.

Experimental `DraftControls` composes the same adapter with English consent, manual
save/check/restore/clear controls and a polite status region. It reads browser
storage only after the enable action, never during render or hydration. Pass the
same definition as `useFlow` and an application-owned namespace. Remount both when
changing flow identity or namespace. The component imports no CSS: style
`draft-controls`, `draft-actions` and `secondary` in the consuming application.
It is an English recipe; configurable translation and JSON transfer UI remain
v1 work. Use the adapter directly for a different presentation or policy.

Experimental `createBrowserSubmissionStore` accepts explicit storage/Web Locks
capabilities after consent. `read()` returns pending attempts only as unknown;
`stage(revision, attempt)` must return saved before transport, and cannot replace
any pending attempt. `clear(revision)` is for definitive server resolution only.
Revision tombstones protect newer attempts from stale tabs. Missing locks or
storage errors fail closed; invalid saved data must be resolved without silently
resetting to idle. See repository `docs/SUBMISSIONS.md`; this is a persistence
boundary, not a transport dispatcher or a success/receipt store.

Experimental `executeSubmission(adapter, attempt, timeoutMs)` calls transport once
with the exact attempt and returns unknown on rejection or deadline. Pass a
positive integer timeout (at most 2,147,483,647 ms). It clears its timer on
settlement and observes late rejections; it neither cancels server work nor
retries. Invoke only after required write-ahead saving, then resolve through the
core using the original request. No storage access, UI state or dispatch is
implicit.
