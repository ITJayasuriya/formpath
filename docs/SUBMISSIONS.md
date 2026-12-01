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

This API is memory-only. Serializing and restoring in-flight attempts requires
the draft validation/migration boundary, which is not implemented yet. A page
reload cannot safely recover idempotency without durable application state.
Do not advertise reload-safe submission until that integration passes. Do not
persist payment/authentication secrets in draft envelopes.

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
