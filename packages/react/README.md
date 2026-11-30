# FormPath react

Private development artifact for isolated package verification. Not published.
See the repository docs/PACKAGES.md for the current API and compatibility limits.

The tested peers are React 19.3.1 and React Hook Form 7.92.0. `useFlow` owns its
RHF instance; send controlled answer events rather than maintaining a second
answer store. Read-only `interaction` exposes dirty/touched state. Core owns
validation and active-payload projection. See repository `docs/RHF.md` for the
composition contract and its current limits.
