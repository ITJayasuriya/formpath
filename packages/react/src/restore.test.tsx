// @vitest-environment jsdom
import { StrictMode } from "react";
import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { DraftEnvelope } from "@formpath-internal/core";
import { loan, loanAnswers } from "../../core/fixtures/flows";
import { useFlow } from "./useFlow";
import { useFlowHistory } from "./useFlowHistory";

const draft: DraftEnvelope = {
  flowId: loan.id,
  schemaVersion: loan.version,
  answers: loanAnswers,
  activeStepId: null,
  updatedAt: "2026-12-02T00:00:00Z",
};
afterEach(cleanup);

it("replaces stale values, interaction, errors and edit intent as one restoration", () => {
  const { result } = renderHook(() => useFlow(loan));
  expect(result.current.interaction.isDirty).toBe(false);
  expect(result.current.interaction.touchedFields).toEqual({});
  act(() => {
    result.current.dispatch({
      type: "answer",
      fieldId: "equipment",
      value: "drill",
    });
    result.current.dispatch({ type: "open", target: { type: "review" } });
    result.current.dispatch({ type: "next" });
  });
  expect(result.current.errors.length).toBeGreaterThan(0);
  act(() => {
    expect(result.current.restore(draft).status).toBe("ready");
  });
  expect(result.current.state).toEqual({
    answers: loanAnswers,
    location: { type: "review" },
  });
  expect(result.current.interaction.isDirty).toBe(false);
  expect(result.current.interaction.touchedFields).toEqual({});
  expect(result.current.errors).toEqual([]);
  act(() => result.current.dispatch({ type: "edit", fieldId: "borrower" }));
  expect(result.current.state.location).toHaveProperty("returnToReview", true);
  act(() => {
    result.current.restore({ ...draft, answers: {}, activeStepId: null });
  });
  expect(result.current.state.answers).toEqual({});
  expect(result.current.state.location).toEqual({
    type: "step",
    stepId: "equipment",
  });
  expect(result.current.hiddenFieldIds).toEqual([]);
});

it("leaves the entire current form intact on invalid or unmigrated imports", () => {
  const { result } = renderHook(() => useFlow(loan));
  act(() => result.current.dispatch({ type: "next" }));
  const before = result.current;
  act(() => {
    expect(
      result.current.restore({ ...draft, answers: { unexpected: "x" } }).status,
    ).toBe("invalid");
    expect(
      result.current.restore({ ...draft, schemaVersion: loan.version + 1 })
        .status,
    ).toBe("migration_required");
    expect(
      result.current.restore(
        { ...draft, schemaVersion: loan.version + 1 },
        () => {
          throw new Error("failed migration");
        },
      ).status,
    ).toBe("invalid");
  });
  expect(result.current).toBe(before);
});

it("uses restored answers for immediately batched edits and guarded navigation", () => {
  const { result } = renderHook(() => useFlow(loan));
  const source = structuredClone(draft);
  act(() => {
    result.current.restore(source);
    result.current.dispatch({ type: "edit", fieldId: "borrower" });
    result.current.dispatch({
      type: "answer",
      fieldId: "borrower",
      value: "individual",
    });
    result.current.dispatch({ type: "next" });
  });
  expect(result.current.state.location.type).toBe("review");
  expect(result.current.state.answers.organisationName).toBe(
    loanAnswers.organisationName,
  );
  expect(result.current.path.payload).not.toHaveProperty("organisationName");
  expect(source).toEqual(draft);
});

it("exposes successful migrations and keeps imported data independent of caller mutation", () => {
  const { result } = renderHook(() => useFlow(loan));
  const source = structuredClone(draft);
  act(() => {
    const restored = result.current.restore(
      { ...source, schemaVersion: loan.version + 1 },
      (old) => ({ ...old, schemaVersion: loan.version }),
    );
    expect(restored).toMatchObject({ status: "ready", migrated: true });
  });
  source.answers.equipment = "changed outside the form";
  expect(result.current.state.answers.equipment).toBe(loanAnswers.equipment);
});

it("focuses the restored heading and synchronizes history under StrictMode", () => {
  window.history.replaceState(null, "", "/");
  function Fixture() {
    const flow = useFlow(loan);
    useFlowHistory(loan, flow);
    return (
      <div ref={flow.root}>
        <h1 id="flow-heading" tabIndex={-1}>
          {flow.state.location.type}
        </h1>
        <button onClick={() => flow.restore(draft)}>Restore</button>
      </div>
    );
  }
  render(
    <StrictMode>
      <Fixture />
    </StrictMode>,
  );
  act(() => screen.getByRole("button", { name: "Restore" }).click());
  expect(document.activeElement).toBe(
    screen.getByRole("heading", { name: "review" }),
  );
  expect(window.location.hash).toContain("review");
});

it("does not let a mutable returned result alter the queued restoration", () => {
  const { result } = renderHook(() => useFlow(loan));
  act(() => {
    const restored = result.current.restore({
      ...draft,
      activeStepId: "borrower",
    });
    if (restored.status !== "ready") throw new Error("expected restored draft");
    restored.draft.answers.equipment = "outside mutation";
    if (restored.state.location.type === "step")
      restored.state.location.stepId = "dates";
  });
  expect(result.current.state.answers.equipment).toBe(loanAnswers.equipment);
  expect(result.current.state.location).toEqual({
    type: "step",
    stepId: "borrower",
  });
});
