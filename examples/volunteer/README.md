# Repair table: Next.js volunteer consumer

A fictional volunteer flow, memory-only until explicit draft consent. Role → conditional repair skills →
session → review and exact-field correction. No application is sent; submission
adapter UI and history binding are still pending for this consumer.

From the repository root, after `npm ci`:

```sh
npm run build:packages
npx next dev examples/volunteer --webpack --port 4180
```

Open http://localhost:4180. The header/footer and page are Server Components;
only the interactive flow is a Client Component. The first response contains the
empty role form; hydration attaches events to that same deterministic tree.
No browser storage or clock participates in server render; React supplies stable
heading IDs. See
[Next's server/client boundary](https://nextjs.org/docs/app/getting-started/server-and-client-components).

The repair-table palette uses linen, workbench green and red corrections, with
an open question column rather than the loan application's progress rail.
Native controls, a 1rem body/control size, 1.6 body line-height and 44px actions
keep the task readable on a phone. Active-only review and exact-field correction
remain the common FormPath signature. Styles are consumer-owned; no new input
renderer or primitive library is introduced.

## Reproduce the package acceptance test

```sh
npx playwright install chromium webkit
npm run test:consumer
```

The test packs both libraries, installs tarballs in a fresh ignored directory,
checks public declarations/ESM/SSR/Vite, then copies this app into that isolated
consumer and runs a production `next build --webpack` and `next start`. Next
uses the existing pinned 16.4.6 dependency. No repository-source aliases are used.
The test checks raw server HTML, hydration console errors, summary/field/heading
focus, role branching, hidden-answer exclusion, review correction, memory-only
reload, keyboard draft consent, manual save/reload/restore, offline clear,
stale-tab conflicts and axe. Mobile-error/desktop-review and desktop/360px/200%-text draft screenshots are
in `test-results/volunteer`.
Local runs use Chromium/WebKit; Linux CI adds Firefox. Temporary installs and
servers are cleaned up on success or assertion failure.

This dynamic example is for local/CI execution. The existing Cloudflare Pages
project serves the static loan demo; it cannot run this Next server. Automated
coverage does not replace the still-required manual screen-reader trial or
independent developer integration feedback.

## Explicit draft policy

The shared `DraftControls` pattern reads storage only after “Enable same-device
drafts”. Enabling does not write or restore. Save captures the current answers
and guarded destination; reload starts empty until the person enables and
explicitly replaces current answers with the saved draft. Clearing a saved copy
keeps current input. A stale tab must check the saved copy before choosing to
replace it. Corrupt or inaccessible storage stays untouched; memory navigation
still works. Only fictitious details belong in this public example.

This app owns namespace `volunteer`, distinct from the loan namespace. Storage
is origin-local, may be evicted and is visible to other people using the browser.
No receipt or pending submission is restored from an answer draft.
