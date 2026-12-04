// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { loan } from "../../core/fixtures/flows";
import { prepareSubmission } from "@formpath-internal/core";
import { useFlow } from "./useFlow";

afterEach(cleanup);

it("keeps one current answer snapshot across batched edits and navigation", () => {
  const { result } = renderHook(() => useFlow(loan));
  // Subscribe before the edit: RHF tracks only observed interaction properties.
  expect(result.current.interaction.isDirty).toBe(false);
  act(() => {
    result.current.dispatch({
      type: "answer",
      fieldId: "equipment",
      value: "drill",
    });
    result.current.dispatch({ type: "next" });
  });
  expect(result.current.state.location).toEqual({
    type: "step",
    stepId: "borrower",
  });
  expect(result.current.state.answers.equipment).toBe("drill");
  expect(result.current.interaction.isDirty).toBe(true);
  expect(result.current.interaction.dirtyFields.equipment).toBe(true);
  expect(result.current.interaction.touchedFields.equipment).toBe(true);
  act(() => result.current.dispatch({ type: "back" }));
  expect(result.current.state.answers.equipment).toBe("drill");
});

it("retains hidden RHF values while projecting only active answers", () => {
  const { result } = renderHook(() => useFlow(loan));
  act(() => {
    for (const [fieldId, value] of Object.entries({
      equipment: "drill",
      borrower: "organisation",
      organisationName: "Synthetic group",
      startDate: "2026-12-01",
      endDate: "2026-12-02",
    })) {
      result.current.dispatch({ type: "answer", fieldId, value });
    }
    result.current.dispatch({ type: "open", target: { type: "review" } });
  });
  expect(result.current.state.location.type).toBe("review");
  act(() => {
    result.current.dispatch({ type: "edit", fieldId: "borrower" });
    result.current.dispatch({
      type: "answer",
      fieldId: "borrower",
      value: "individual",
    });
    result.current.dispatch({ type: "next" });
  });
  expect(result.current.state.location.type).toBe("review");
  expect(result.current.state.answers.organisationName).toBe("Synthetic group");
  expect(result.current.path.payload).not.toHaveProperty("organisationName");
  expect(prepareSubmission(loan, result.current.state.answers).status).toBe(
    "valid",
  );
  act(() =>
    result.current.dispatch({
      type: "answer",
      fieldId: "borrower",
      value: "organisation",
    }),
  );
  expect(result.current.path.payload.organisationName).toBe("Synthetic group");
});

it("revalidates corrected values without a new focus request", () => {
  const { result } = renderHook(() => useFlow(loan));
  act(() => result.current.dispatch({ type: "next" }));
  expect(result.current.focus).toEqual({ type: "errors" });
  expect(result.current.errors).toHaveLength(1);
  act(() =>
    result.current.dispatch({
      type: "answer",
      fieldId: "equipment",
      value: "drill",
    }),
  );
  expect(result.current.errors).toEqual([]);
  expect(result.current.focus).toBeNull();
});

it("does not mutate the answer store when an unknown field is rejected", () => {
  const { result } = renderHook(() => useFlow(loan));
  expect(() =>
    result.current.dispatch({
      type: "answer",
      fieldId: "unexpected",
      value: "ignored",
    }),
  ).toThrow("Unknown field");
  expect(result.current.state.answers).toEqual({});
});
