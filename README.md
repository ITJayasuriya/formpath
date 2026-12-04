# FormPath

[![CI](https://github.com/ITJayasuriya/formpath/actions/workflows/ci.yml/badge.svg)](https://github.com/ITJayasuriya/formpath/actions/workflows/ci.yml)

Accessible conditional-form toolkit in development. The internal alpha includes a pure typed flow engine and a React equipment-loan demo that defaults to memory only: conditional organisation details, date validation, active-answer review and exact-field corrections. Demo receipts are local; no application is sent or equipment reserved.

Packages are not yet published. History routes and RHF answer ownership are implemented locally. Pure submission contracts are tested; a packed Next.js volunteer SSR/hydration consumer is implemented locally. The local loan consumer offers opt-in manual draft save/restore/clear with stale-tab protection; the deployed demo remains memory-only. Submission UI integration, volunteer persistence and release gates remain in progress. See [the alpha integration guide](docs/alpha-integration.md) for current boundaries.

## Local development

Use Node 24.21.0.

```sh
npm ci
npm run dev
npm run check
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e:local # Chromium and WebKit on this Mac; CI runs all three browsers
```

Read [implementation plan](docs/IMPLEMENTATION.md), [engineering standards](docs/ENGINEERING.md) and [current status](docs/STATUS.md).

## Contributions

See [CONTRIBUTING.md](CONTRIBUTING.md). Report defects with synthetic data only.

[Live demo](https://isuru-formpath.pages.dev) · [Delivery board](https://github.com/users/ITJayasuriya/projects/2) · [Setup results](docs/SETUP-RESULT.md)

Package development, compatibility and publication gates: [package guide](docs/PACKAGES.md).

Submission lifecycle and server responsibilities: [adapter contract](docs/SUBMISSIONS.md).

The [Next.js volunteer consumer](examples/volunteer/README.md) runs locally and in CI; it is not hosted on the static demo.
