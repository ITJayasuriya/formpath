# 005 — ESM package boundaries before the second consumer

29 November 2026. Development API, not stable publication.

Use TypeScript's ESM/declaration output with NodeNext resolution. A new bundler
would add configuration and client-directive risk without a requirement to bundle
these small libraries. Core declares Zod; React declares core and peers the one
tested React version. No duplicate React or cross-package source imports.

Strict review of the branch found two boundary problems to resolve: fresh dev/test
commands could load absent dist exports, and a consumer nested in the repository
could accidentally resolve undeclared dependencies from its parent. Build hooks
now cover fresh dev/test and verification asserts isolated runtime resolutions.
Do not generalize this into a build framework or dependency registry. No product
validation or navigation policy moves out of core. All files remain below 1k lines.

Tarball checks cover types, runtime exports, dependency shape, contents and a real
Vite build. They caught the fixture's missing explicit Node type selection; fixed.
No domain behavior changes justify new parallel validation rules. Existing domain
and browser tests protect the application during the import migration.

No new external dependency version or lockfile upgrade. Reviewed lockfile adds
only workspace edges/metadata. Private staging names preserve the owner's scope
restriction while npm identity/trusted publishing are unverified. Remaining risks:
no Next integration/hydration yet, one React version, no CJS or theme artifact,
no manual screen-reader run and no independent integration trial. These are open
acceptance work, not waived v1 gates.
