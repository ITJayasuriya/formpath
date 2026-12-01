import { describe, expect, it } from "vitest";
import { loan, loanAnswers, volunteer } from "../fixtures/flows.js";
import { activePath } from "./path.js";
import {
  exportDraft,
  importDraft,
  restoreDraft,
  type DraftEnvelope,
} from "./drafts.js";

const draft: DraftEnvelope = {
  flowId: loan.id,
  schemaVersion: loan.version,
  answers: loanAnswers,
  activeStepId: null,
  updatedAt: "2026-12-02T00:00:00Z",
};
describe("draft boundary", () => {
  it("round-trips hidden answers but excludes them from the active payload", () => {
    const restored = importDraft(loan, exportDraft(loan, draft));
    expect(restored.status).toBe("ready");
    if (restored.status !== "ready") throw new Error("not restored");
    expect(restored.migrated).toBe(false);
    expect(restored.state.location).toEqual({ type: "review" });
    expect(restored.state.answers.organisationName).toBe("Synthetic workshop");
    expect(activePath(loan, restored.state.answers).payload).not.toHaveProperty(
      "organisationName",
    );
  });
  it("guards review, hidden destinations and invalid dates through canonical navigation", () => {
    for (const activeStepId of [null, "organisation", "dates"]) {
      const restored = restoreDraft(loan, {
        ...draft,
        answers: { borrower: "individual" },
        activeStepId,
      });
      expect(restored.status === "ready" && restored.state.location).toEqual({
        type: "step",
        stepId: "equipment",
      });
    }
    const restored = restoreDraft(loan, {
      ...draft,
      answers: { ...loanAnswers, endDate: "bad-date" },
    });
    expect(restored.status === "ready" && restored.state.location).toEqual({
      type: "step",
      stepId: "dates",
    });
  });
  it("reports migration explicitly and validates migration output", () => {
    const old = { ...draft, schemaVersion: 2 };
    expect(restoreDraft(loan, old)).toEqual({
      status: "migration_required",
      fromVersion: 2,
      toVersion: 1,
    });
    expect(restoreDraft(loan, old, () => draft)).toMatchObject({
      status: "ready",
      migrated: true,
    });
    for (const migrate of [
      () => old,
      () => ({ ...draft, flowId: "other" }),
      () => {
        throw new Error("migration failed");
      },
    ])
      expect(restoreDraft(loan, old, migrate)).toEqual({ status: "invalid" });
  });
  it.each([
    { ...draft, flowId: "other" },
    { ...draft, answers: { constructor: "unsafe" } },
    { ...draft, answers: { equipment: [] } },
    { ...draft, answers: { unknown: "data" } },
    { ...draft, activeStepId: "receipt" },
    { ...draft, updatedAt: "yesterday" },
    { ...draft, receiptId: "pretend-success" },
    { ...draft, submissionAttempt: {} },
  ])(
    "rejects incompatible data without discarding the original: %j",
    (input) => {
      const original = structuredClone(input);
      expect(restoreDraft(loan, input)).toEqual({ status: "invalid" });
      expect(input).toEqual(original);
    },
  );
  it("keeps false and array answers and clones imported values", () => {
    const input = {
      ...draft,
      flowId: volunteer.id,
      answers: { role: "repair", skills: ["electronics"], available: false },
    };
    const restored = restoreDraft(volunteer, input);
    expect(restored.status).toBe("ready");
    input.answers.skills.push("textiles");
    if (restored.status === "ready")
      expect(restored.state.answers).toEqual({
        role: "repair",
        skills: ["electronics"],
        available: false,
      });
  });
  it("bounds malformed imports and exports", () => {
    for (const json of ["{", "null", "x".repeat(1_000_001)])
      expect(importDraft(loan, json)).toEqual({ status: "invalid" });
    expect(() =>
      exportDraft(loan, {
        ...draft,
        answers: { equipment: "x".repeat(10001) },
      }),
    ).toThrow("Invalid draft");
  });
});
