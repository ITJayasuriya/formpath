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
See the repository's `docs/drafts.md` before integrating; submission-attempt durability
and consent/save-status/conflict UI are still unfinished.

`useFlow().restore(envelope, migrate?)` validates before replacing RHF answers and
interaction state, then opens the guarded destination with heading focus. Failed
imports preserve current input. Call only after explicit restoration consent; it
does not read storage, save a draft or restore a successful submission.
