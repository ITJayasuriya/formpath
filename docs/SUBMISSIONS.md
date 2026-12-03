# Submission attempts and adapter contract

The private core workspace exports `submissionTransition` and the
`SubmissionState`, `SubmissionEvent`, `SubmissionRequest`, `SubmissionAttempt`,
`SubmissionAdapter` and `SubmissionResult` types. This is a development API;
the loan UI still generates a local receipt without invoking an adapter.
Nothing in the public demo sends an application to an organisation.

Start with `{ status: "idle", sequence: 0 }`. A `submit` event carries the current
answers and an application-generated globally unique `attemptId` (for example,
`crypto.randomUUID()` at the event boundary). The reducer revalidates the whole
active payload, copies arrays and freezes the attempt. Invalid answers return
errors and no request. Hidden/unknown answers never enter the snapshot.

Commit the returned state synchronously before executing its `request` once.
Do not run the adapter from a React state-updater/reducer function: React can
replay those functions. A ref or an application-owned event dispatcher must
serialize click events before any await. Render state is a view of that store.
The core transition has no timers, storage, network, random IDs or browser APIs.

For a returned request, invoke `adapter(request.attempt)` and dispatch
`{ type: "resolve", request, result }` with that exact request object. Catch a
transport rejection and resolve it as `{ type: "unknown" }`. An application-owned
finite timeout must do the same: aborting a request does not prove the server
aborted its work. Clear timeout resources when the call settles. Sequence and
attempt-identity guards ignore responses from earlier transport calls. The
sequence identifies a call; the attempt ID identifies the logical submission.

| Result                        | Meaning                                             | Permitted action                                               |
| ----------------------------- | --------------------------------------------------- | -------------------------------------------------------------- |
| `success` with `receiptId`    | Adapter confirms acceptance                         | Show the confirmed receipt; no further sends in this lifecycle |
| `validation` with safe `code` | Server definitively rejected this attempt           | Correct answers, then submit with a new key                    |
| `retryable` with safe `code`  | Server definitively rejected without accepting work | Retry same key/payload, or correct and use a new key           |
| `unknown`                     | Acceptance cannot be established                    | Resolve/retry the same attempt; block a fresh submission       |

Malformed responses become unknown. Failure codes are bounded identifiers,
not raw server messages; consumers translate them into safe UI text. An adapter
must parse its own transport format and map it into this tagged contract. An
HTTP error alone does not establish non-acceptance. In particular, do not map an
ambiguous gateway timeout to `retryable`. The reducer validates result shape at
runtime even for typed adapters. Server field-error translation is application
owned; these codes do not bypass core field validation or contain raw answers.

A `retry` event returns the exact same immutable attempt from unknown or a
retryable failure. Double submit and concurrent retry produce no request. Edited
answers cannot replace an unresolved attempt; explain the pending outcome to
the user and offer resolution. After definitive rejection, a new submission
requires a new key. Key uniqueness across prior lifecycles/devices is the
application's responsibility; the reducer rejects immediate key reuse but is
not an unbounded historical key registry. Never reset an unknown attempt to
idle just to enable another button. Navigation/answers can remain editable, but
those edits must not silently replace the request snapshot.

## Opt-in durable attempt recovery

The pure `exportSubmissionAttempt(flow, attempt)` and
`importSubmissionAttempt(flow, json)` functions serialize an attempt separately
from answer drafts. No browser storage is accessed automatically. Import returns
`{ status: "ready", state }` or `{ status: "invalid" }`. A ready state is always
`unknown`, sequence zero, with a fresh immutable attempt snapshot. Import does not
send a request. Dispatch `retry` explicitly to obtain a new request; never reuse
a pre-reload request object. This also prevents old callbacks from settling a
new transport call.

The JSON boundary is limited to one million UTF-16 code units, bounded strings
and arrays, strict metadata, current flow/version, and a fully valid active-only
payload. Extra hidden/unknown answers are rejected rather than removed. There is
no attempt migration: changing an already-sent payload while retaining its key
would break the server contract. Keep the matching definition available for
recovery, or ask the server to resolve the old attempt through an application-
owned authenticated recovery path. Invalid stored data never implies idle,
success, or safe permission to submit a new attempt.

Use this write-ahead protocol when the user has consented to same-device saving:

1. Restore any existing pending attempt after hydration, before enabling a new
   submission. Keep a visible restoring/unavailable state while this is unresolved.
2. Serialize dispatches and acquire the application's cross-tab submission lock.
   Re-read pending metadata under that lock before creating a fresh attempt.
3. Validate and synchronously commit the new submitting state. Export and durably
   save its immutable attempt **before** invoking the adapter. If storage fails,
   do not send; preserve the key and show a retry-saving action. The application
   must distinguish unsent from sent/unknown; the core intentionally cannot know.
4. Send the exact returned request once. On timeout or response loss, preserve
   the saved attempt. After reload, import as unknown and offer explicit retry of
   that original snapshot, even when current draft answers have changed.
5. Persist confirmed outcomes separately when needed. Atomically clear/replace
   only the matching attempt after definitive resolution; an old tab must not
   delete a newer pending attempt. Clearing an answer draft does not cancel work
   already accepted by a server. Warn before discarding unresolved recovery data.

These codecs do not implement storage transactions, cross-tab orchestration,
server authentication, integrity signatures or success receipts. Same-origin
storage is untrusted and may be cleared/evicted. Do not persist credentials or
sensitive answers. The server remains authoritative; a local success record must
never bypass server resolution. The existing answer-draft store cannot hold
submission metadata and must not silently overwrite it.

`submission-recovery.test.ts` and `tests/submission-recovery.spec.ts` prove
accepted-response-loss, durable save/reload, offline unknown state and identical
online replay with one reference-server acceptance. The browser route is a
synthetic intercepted endpoint, not an actual application service. The public
loan/volunteer consumers still need consent, restoring/save/conflict states and
submission controls; they do not yet expose this workflow to users.

## Server responsibilities and executable reference

`packages/core/fixtures/submission-server.ts` is a synthetic test-only server,
excluded from npm packs and browser bundles. It independently validates flow ID,
version, active fields and date rules; refuses extra hidden/unknown keys;
canonicalizes object keys; fingerprints the payload with SHA-256; and stores
one demo receipt for each attempt. Matching replays return the original receipt.
A changed payload with the same key is rejected without replacing that receipt.
Array order remains part of the payload identity.

`submission-contract.test.ts` proves accepted-but-response-lost recovery,
concurrent replay, key-order independence, conflicts and untrusted input rejection.
Its synchronous map lookup/insert is atomic only within one JS process. A real
server must atomically commit the accepted operation and receipt with a unique
key constraint and payload hash, scoped to the authenticated principal and flow.
It also owns independent validation, authorization, CSRF protection where needed,
rate limits, body limits, retention and a documented key-expiry/recovery policy.
The toolkit cannot guarantee exactly-once processing on an arbitrary server.

The fixture is not a hosted endpoint, durable database, production server or
submission service. No Supabase deployment is needed for this contract.
Run `npm test` for lifecycle/reference tests and `npm run test:consumer` to
exercise the public API and declarations from actual isolated tarballs.
