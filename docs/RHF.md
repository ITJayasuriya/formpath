# React Hook Form composition

`useFlow` uses React Hook Form (RHF) as its sole answer store. Install the tested
`react-hook-form@7.92.0` peer alongside React `19.3.1`; these private development
packages are not yet published. Core remains independent of React and RHF.

```tsx
const flow = useFlow(definition);
const value = flow.state.answers.name;

<input
  id="field-name"
  value={typeof value === "string" ? value : ""}
  onChange={(event) =>
    flow.dispatch({
      type: "answer",
      fieldId: "name",
      value: event.target.value,
    })
  }
/>;
```

Applications provide ordinary labelled native controls (or their own accessible
controlled components). Send strings, booleans or string arrays through the
answer event. Keep dates as date-only strings. Do not convert a checkbox boolean
through `String`, or multi-choice answers through comma-separated text. The loan
app in `src/LoanApp.tsx` demonstrates radio groups and date/text controls with
labels, required state and error associations.

Read values from `flow.state.answers`, and active review/submission data from
`flow.path.payload` / core `prepareSubmission`. Never submit RHF's complete value
store: hidden answers are intentionally retained there. Progression uses core
validation, not RHF `handleSubmit` or a second resolver with competing rules.

The binding uses `useWatch` to render values and takes a `getValues` snapshot
before each event. Therefore an edit followed immediately by next/open sees the
new answer, including when React batches the events. The pure navigation reducer
retains location, errors, focus and hidden notices; it does not retain answers.
Only transient core transition results contain an answer snapshot. No effect
copies values between two stores, and no form mutation occurs inside a reducer.

`flow.interaction` exposes RHF's read-only form state. Observe `isDirty`,
`dirtyFields` or `touchedFields` during render to subscribe. An answer event marks
the field dirty relative to its empty initial value and touched on first edit;
this API does not promise native blur-based touched semantics. Dirty does not
mean saved. There is no persistence, automatic autosave or reset method yet.

All edits go through `dispatch`. The underlying mutable RHF instance, `register`,
`reset` and `setValue` are deliberately not exposed: mutations through another
route would bypass branch notices, error correction and lost-step recovery.
This binding owns its RHF instance; it does not connect an existing application
RHF instance. Use application-owned controls with the answer event rather than
nesting a second form state provider around the same answers.

`shouldUnregister: false` retains hidden values until this mounted flow is lost.
Reload clears them. When adding drafts, restoration must become an explicit
core/binding event with validated answers; changing `defaultValues` at runtime
is not a restoration contract. Keep the definition stable for a mounted flow;
remount for another flow. History remains opt-in and reads no browser state
during SSR. Next.js hydration in a real packed consumer remains unverified.

## Verification and review

The 30 November component regressions cover event batching, dirty/touched state,
branch hiding/reappearance, active submission projection, correction without a
focus request and rejection of unknown fields before store mutation. Existing
loan/history browser journeys exercise actual focus and native controls; the
Node render test and packed consumer cover deterministic SSR, not hydration.

Thermo-Nuclear self-review of this change resolved the main architecture risk by
removing reducer-owned answers entirely instead of introducing two-way effects.
Reducers remain pure under replay; event-time snapshots handle batched edits.
Unknown IDs fail before RHF mutation; core still validates values on progression.
The added peer is already pinned in the repository, the lockfile is reproducible,
and no package version changed. No wrapper hook, generic renderer, secondary
validation schema or file approaching 1,000 lines was introduced. No unresolved
structural finding was identified. This is a change review, not the weekly
whole-project audit or an independent human approval.

RHF contracts: [useForm](https://react-hook-form.com/docs/useform),
[getValues](https://react-hook-form.com/docs/useform/getvalues), and
[useWatch](https://react-hook-form.com/docs/usewatch).
