# Opt-in drafts (experimental)

Both examples remain memory-only. These public pre-release APIs are an adapter
foundation; they do not yet provide the consent, restoring, save-status or
conflict-resolution UI. Never describe an in-memory form as automatically saved.

## Envelope and restoration

`DraftEnvelope` contains `flowId`, `schemaVersion` (the definition version),
`answers`, `activeStepId` (null means review), and UTC ISO `updatedAt`. Consumers
supply the timestamp. `exportDraft(flow, envelope)` returns validated JSON;
`importDraft(flow, json, migrate?)` bounds imports to one million characters.
`restoreDraft` accepts an already decoded unknown value. All are core exports.

The result is `ready` (draft, guarded state and explicit `migrated` boolean),
`migration_required` (from/to versions), or `invalid`. Incomplete input, invalid
choices/dates and hidden answers are kept for correction; unexpected fields,
metadata and incompatible value shapes are rejected. Hidden answers are never
projected into submission payloads. Restored destinations use the same prerequisite
guard as navigation, with no persisted review-edit intent or successful receipt.

Supply a pure migration only for explicitly supported version transitions. It
receives a parsed copy, returns the full current envelope, and must explicitly
rename/remove incompatible fields. Both the flow ID and resulting version must
match; thrown errors or malformed output are rejected. Do not silently reset
unreadable drafts. Keep the original stored/exported data until the user chooses
how to proceed. A migration result is not automatically saved.

## Applying a draft to React

After the user chooses a saved/imported copy, call `flow.restore(envelope, migrate?)`
on the object returned by `useFlow`. Pass the envelope (or decoded unknown input),
not a `DraftRestore` result or raw JSON string. The hook validates through core
before changing anything and returns the same `DraftRestore` union. For a browser
store result, pass `read.draft.draft` only when `read.status === "read"` and
`read.draft?.status === "ready"`; migration already happened during the store read.

A ready result replaces all RHF values, including removing old keys, resets dirty/
touched state, clears stale validation and review-edit intent, and opens the guarded
destination with heading focus. Invalid or migration-required imports leave the
current form intact. Hidden answers remain available and are still excluded from
active payloads. Returned data cannot mutate the queued navigation or RHF values.
The history hook records the resulting location through its normal navigation path.

Call restoration from an explicit user action, or a consent-controlled effect after
hydration before enabling edits. Never continuously restore on rerenders or storage
events: doing so can replace focused input and unsaved work. Keep any app-owned demo
receipt/submission state out of the answer hook; resolve unknown submission attempts
before replacing their answers. This method performs no storage reads/writes and
cannot record consent, save migrations, select a conflicting copy or invent success.

## Same-device browser adapter

After explicit consent and after hydration, access `window.localStorage` inside
try/catch and pass it plus `navigator.locks` to
`createBrowserDraftStore(flow, applicationNamespace, storage, locks, migrate?)`
from the React package. Access to browser capabilities can itself throw; construction
never reads browser globals or storage. No React effect automatically enables it.

- `read()` returns `read` with a revision and restoration result, or
  `invalid`/`unavailable`. A missing or cleared draft has null draft; a never-used
  store has null revision. Show migration/failure states explicitly.
- `write(expectedRevision, envelope)` saves only if the current revision matches.
  Capture the revision when loading, then retain each successful returned revision.
  A `conflict` includes the current snapshot; ask which copy to keep. Do not retry
  automatically with the newer revision. To keep the local copy, the user must
  explicitly choose it before a new write using the current revision.
- `write(expectedRevision, null)` clears the answers, retaining only a random
  revision tombstone. Stale tabs therefore cannot resurrect a cleared draft.
- All writes/clears use an exclusive Web Lock on the same storage key. Without
  Web Locks, or on storage/lock/quota failure, return `unavailable` and keep the
  memory form usable. No unsafe unlocked fallback is used.

A UI may subscribe to the browser `storage` event for `store.key`; re-read and
offer a choice without replacing focused input. The shared manual controls
instead detect stale revisions on write and require an explicit saved-copy check. Locking protects
cooperating FormPath writers in the same origin/storage partition. It cannot
protect against arbitrary scripts, manual storage clearing, eviction or user
changes outside the adapter. Storage is not encryption or backup. Offer explicit
JSON export/import and explain shared-device exposure before consent.

## Submission boundary and remaining integration

These are answer drafts, not durable submission recovery. They intentionally
reject submission-attempt metadata. Consumers must not enable reload-and-resubmit
for an unknown transport outcome using only this envelope: the original key and
immutable payload must be durably retained by the separate submission integration.
Core persisted-attempt import/export is implemented separately. Both consumers
now provide consent/manual save/check/restore/clear UI with browser reload and
conflict coverage. Application submission write-ahead/retry UI and JSON draft
transfer UI remain mandatory v1 work.

## Verification

Unit tests cover malformed/foreign/reserved data, immutable imports, partial
answers, guarded destinations, migrations and storage denial. Browser tests use
actual same-context tabs, localStorage and Web Locks: simultaneous writes yield
one save and one conflict; clearing blocks a stale save; simulated quota failure
preserves existing storage. The packed consumer exercises public exports/types
without browser globals. Run `npm run check`, `npm test`, `npm run test:e2e:local`
and `npm run test:consumer`; Linux CI additionally runs Firefox.

Strict review kept persistence outside the navigation reducer and RHF answer
store. One serialized core envelope is the storage payload; this removes duplicate
validation and unchecked decoding during save. Tombstones replace a separate
deleted-state mode and prevent an ABA reset to the initial null revision. No new
dependency. The original storage boundary is unchanged by shared draft controls.

## Ready-made English controls or a headless adapter

```tsx
const flow = useFlow(definition);
return (
  <DraftControls
    flow={flow}
    definition={definition}
    namespace="my-application"
  />
);
```

Import both from `@formpath-internal/react` while packages remain private. Render
the controls outside your form so their buttons cannot submit it. The definition
must match the flow; remount the binding and controls if definition identity or
namespace changes. Do not share a namespace across independent application
contexts. The adapter also includes the flow ID in its key.

This recipe contains English copy and imports no CSS. Applications style
`.draft-controls`, `.draft-actions` and `.secondary`; the volunteer example uses
its existing green/linen palette and the loan uses its own paper/ink tokens.
The heading uses a stable React ID and status messages are polite announcements.
Nothing reads storage during SSR, render or hydration; explicit enable reads,
manual save writes and explicit restore calls the existing validated `restore`.
Invalid or migration-needed copies are kept untouched with writes disabled.

For a different language, export/import UI, proactive cross-tab notifications or
a different consent policy, compose `createBrowserDraftStore` and `flow.restore`
directly. Do not duplicate core validation or bypass revision conflicts.
