"use client";

import { useEffect, useState } from "react";
import {
  useFlow,
  useFlowHistory,
  ErrorSummary,
  DraftControls,
} from "@formpath-internal/react";
import { volunteer, optionLabels } from "./definition";

export default function Volunteer() {
  const flow = useFlow(volunteer);
  const recovered = useFlowHistory(volunteer, flow);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const location = flow.state.location;
  const step = flow.path.steps.find(
    (s) => location.type === "step" && s.id === location.stepId,
  );
  const field = step?.fields[0];
  const error = flow.errors.find((e) => e.fieldId === field?.id);
  return (
    <main ref={flow.root} data-hydrated={hydrated}>
      <p className="eyebrow">A place at the repair table</p>
      <h1 id="flow-heading" tabIndex={-1}>
        {step?.title ?? "Review your volunteering"}
      </h1>
      <p>Choose how you would help at a fictional community repair event.</p>
      <p role="status" aria-label="Volunteer navigation">
        {recovered
          ? "That page is unavailable with your current answers. We returned you to the first available question."
          : "Your answers stay in this visit unless you explicitly save a draft."}
      </p>
      <ol aria-label="Your progress">
        {flow.path.steps.map((s) => (
          <li key={s.id} aria-current={s.id === step?.id ? "step" : undefined}>
            {s.title}
          </li>
        ))}
      </ol>
      <ErrorSummary errors={flow.errors}>
        {() => `Choose or enter ${field?.label.toLowerCase()}.`}
      </ErrorSummary>
      {flow.hiddenFieldIds.length > 0 && (
        <p role="status">
          Repair skills are retained for this visit, but excluded from your
          review.
        </p>
      )}
      {field ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            flow.dispatch({ type: "next" });
          }}
        >
          {field.kind === "choice" ? (
            <fieldset
              id={`field-${field.id}`}
              aria-describedby={error ? `error-${field.id}` : undefined}
              aria-invalid={!!error}
            >
              <legend>{field.label}</legend>
              {field.options.map((option) => (
                <label key={option}>
                  <input
                    type="radio"
                    name={field.id}
                    required
                    value={option}
                    checked={flow.state.answers[field.id] === option}
                    onChange={() =>
                      flow.dispatch({
                        type: "answer",
                        fieldId: field.id,
                        value: option,
                      })
                    }
                  />
                  {optionLabels[option]}
                </label>
              ))}
            </fieldset>
          ) : (
            <>
              <label htmlFor={`field-${field.id}`}>{field.label}</label>
              <input
                id={`field-${field.id}`}
                required
                value={String(flow.state.answers[field.id] ?? "")}
                aria-invalid={!!error}
                aria-describedby={error ? `error-${field.id}` : undefined}
                onChange={(e) =>
                  flow.dispatch({
                    type: "answer",
                    fieldId: field.id,
                    value: e.target.value,
                  })
                }
              />
            </>
          )}
          {error && (
            <p className="error" id={`error-${field.id}`}>
              Choose or enter {field.label.toLowerCase()}.
            </p>
          )}
          <div className="actions">
            <button type="submit">
              {location.type === "step" && location.returnToReview
                ? "Confirm change"
                : "Continue"}
            </button>
            <button
              type="button"
              onClick={() => flow.dispatch({ type: "back" })}
            >
              Back
            </button>
          </div>
        </form>
      ) : (
        <>
          <dl>
            {flow.path.steps.flatMap((s) =>
              s.fields.map((f) => (
                <div key={f.id}>
                  <dt>{f.label}</dt>
                  <dd>
                    {optionLabels[String(flow.path.payload[f.id])] ??
                      String(flow.path.payload[f.id])}
                  </dd>
                  <dd>
                    <button
                      onClick={() =>
                        flow.dispatch({ type: "edit", fieldId: f.id })
                      }
                    >
                      Change {f.label.toLowerCase()}
                    </button>
                  </dd>
                </div>
              )),
            )}
          </dl>
          <p>This is a practice review, not a submitted application.</p>
        </>
      )}
      <DraftControls flow={flow} definition={volunteer} namespace="volunteer" />
    </main>
  );
}
