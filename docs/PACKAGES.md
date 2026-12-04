# Development package integration

The two private workspaces are buildable development artifacts, not published npm
packages. Node 24, TypeScript 6.0.3 and React 19.3.1 are currently tested. Do not
advertise other React versions or CommonJS support. Browser ESM and Node ESM are
supported by the current checks; the volunteer consumer also verifies Next.js SSR/hydration locally.

Run `npm ci`, then `npm run dev`. The predev hook builds the package exports.
After changing package source, rerun `npm run build:packages` (or restart dev).
There is no package watch process yet. `npm test`, `npm run check` and
`npm run build` also build packages first. Keep dependency order core → React.

## Ownership and imports

- `@formpath-internal/core`: definition parsing/inference, active path/payload,
  validation and pure transitions. Zod is its sole runtime dependency; no React.
- `@formpath-internal/react`: `useFlow`, optional `useFlowHistory`, `ErrorSummary`, experimental English `DraftControls`
  and ID-only hash helpers. React is a peer, never bundled. The ESM entry retains
  `use client`; it does not read browser state during server render.
- Loan UI, English field errors, labels, fixtures and CSS remain application
  owned. The optional draft-controls recipe supplies its own English consent copy. These packages do not export primitive inputs, a renderer or a theme.
  Styled/headless pattern documentation and explicit theme exports remain v1 work.

Only root named exports are public. Relative source imports, fixtures and private
subpaths are unsupported for consumers. The packages emit `.js` ESM references
and `.d.ts` declarations through TypeScript, without introducing a bundler layer.
Core's parser remains the sole definition trust boundary.

## Clean tarball checks

`npm run test:consumer` packs each workspace, installs copied tarballs into a
fresh ignored fixture, then checks the content allowlist, inferred answer unions,
private-subpath rejection, active-only payload and deterministic React server
render with no window. It builds a minimal Vite application and checks that
runtime resolutions stay inside the fixture instead of falling back to the
repository's node_modules. Cleanup runs even on failure. Install scripts are
disabled; no npm login or production secrets are used. Registry access is needed
for pinned consumer tool versions and their transitive dependencies.

The check also builds the [volunteer consumer](../examples/volunteer/README.md)
with production Next.js, inspects raw server HTML and tests hydration, focus,
branch correction, offline editing and reload in Chromium/WebKit locally; Linux
CI adds Firefox. The required quality CI installs browsers before this check.
Existing loan Playwright journeys cover the real Vite workspace consumer. Vite may warn that `use client` is ignored in its browser
bundle; the original package artifact preserves the directive for an RSC-aware
consumer. The volunteer test exercises that RSC boundary using the actual tarballs.

## Versioning and publication gates

Changesets records API changes. Packages remain `private: true` at version 0.0.0
until the second consumer and release API review. No publish workflow is enabled.
On 29 November, proposed `@isurutj/formpath-core` and `@isurutj/formpath-react`
returned registry 404; this does not reserve names. `npm whoami` returned ENEEDAUTH,
so scope ownership and trusted-publisher configuration are not verified. Keep the
internal names until those gates can be checked. First publication may need owner
setup; no action is needed for ongoing local development.

Before release: verify names/owner binding, switch names and dependency edges,
rerun all packed Vite/Next tests, select stable versions/peer ranges based on actual
compatibility evidence, check license/contents/security, configure protected OIDC
publishing/provenance, then publish a preview before v1. Do not remove the private
guard or claim installation from npm before those steps succeed.
