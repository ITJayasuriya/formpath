import { describe, expect, it } from "vitest";
import { loan, loanAnswers, volunteer } from "../fixtures/flows";
import { submissionTransition, type SubmissionState } from "./submission";

const idle: SubmissionState = { status: "idle", sequence: 0 };
const start = (attemptId = "attempt-1") =>
  submissionTransition(loan, idle, {
    type: "submit",
    answers: loanAnswers,
    attemptId,
  });

describe("submission lifecycle", () => {
  it("validates all active answers before creating any request", () => {
    const invalid = submissionTransition(loan, idle, {
      type: "submit",
      answers: {},
      attemptId: "valid-key",
    });
    expect(invalid.state).toBe(idle);
    expect(invalid.request).toBeNull();
    expect(invalid.errors.map((error) => error.fieldId)).toEqual([
      "equipment",
      "borrower",
      "startDate",
      "endDate",
    ]);
    const dateError = submissionTransition(loan, idle, {
      type: "submit",
      answers: { ...loanAnswers, endDate: "2026-11-01" },
      attemptId: "valid-key",
    });
    expect(dateError.errors[0]?.translationKey).toBe("dateOrder");
  });

  it("snapshots and freezes active answers, including arrays", () => {
    const skills = ["textiles"];
    const result = submissionTransition(volunteer, idle, {
      type: "submit",
      answers: {
        role: "repair",
        skills,
        available: false,
        unknown: "excluded",
      },
      attemptId: "volunteer-1",
    });
    skills.push("electronics");
    expect(result.request?.attempt.payload).toEqual({
      role: "repair",
      skills: ["textiles"],
      available: false,
    });
    expect(Object.isFrozen(result.request?.attempt)).toBe(true);
    expect(Object.isFrozen(result.request?.attempt.payload)).toBe(true);
    expect(Object.isFrozen(result.request?.attempt.payload.skills)).toBe(true);
    expect(start().request?.attempt.payload).not.toHaveProperty(
      "organisationName",
    );
  });

  it("blocks double submit, concurrent retry and resubmission after success", () => {
    const begun = start();
    expect(
      submissionTransition(loan, begun.state, {
        type: "submit",
        answers: loanAnswers,
        attemptId: "attempt-2",
      }).request,
    ).toBeNull();
    expect(
      submissionTransition(loan, begun.state, { type: "retry" }).request,
    ).toBeNull();
    const done = submissionTransition(loan, begun.state, {
      type: "resolve",
      request: begun.request!,
      result: { type: "success", receiptId: "demo-receipt" },
    });
    expect(done.state.status).toBe("succeeded");
    expect(
      submissionTransition(loan, done.state, {
        type: "submit",
        answers: loanAnswers,
        attemptId: "attempt-3",
      }).request,
    ).toBeNull();
  });

  it("retains exactly the same attempt on unknown-outcome retry and ignores stale transport results", () => {
    const begun = start();
    const unknown = submissionTransition(loan, begun.state, {
      type: "resolve",
      request: begun.request!,
      result: { type: "unknown" },
    });
    expect(unknown.state.status).toBe("unknown");
    expect(
      submissionTransition(loan, unknown.state, {
        type: "submit",
        answers: { ...loanAnswers, equipment: "projector" },
        attemptId: "different-key",
      }).request,
    ).toBeNull();
    const retry = submissionTransition(loan, unknown.state, { type: "retry" });
    expect(retry.request?.attempt).toBe(begun.request?.attempt);
    expect(retry.request?.sequence).toBe(2);
    const stale = submissionTransition(loan, retry.state, {
      type: "resolve",
      request: begun.request!,
      result: { type: "success", receiptId: "late" },
    });
    expect(stale.state).toBe(retry.state);
    const done = submissionTransition(loan, retry.state, {
      type: "resolve",
      request: retry.request!,
      result: { type: "success", receiptId: "confirmed" },
    });
    expect(done.state).toMatchObject({
      status: "succeeded",
      receiptId: "confirmed",
    });
  });

  it.each([
    null,
    {},
    { type: "success", receiptId: "" },
    { type: "retryable", code: "server message with private data" },
    { type: "success", receiptId: "ok", extra: true },
  ])("treats malformed adapter result %j as unknown", (result) => {
    const begun = start();
    expect(
      submissionTransition(loan, begun.state, {
        type: "resolve",
        request: begun.request!,
        result,
      }).state.status,
    ).toBe("unknown");
  });

  it("retries definitive transient rejection but requires a new key for edited answers", () => {
    const begun = start();
    const failed = submissionTransition(loan, begun.state, {
      type: "resolve",
      request: begun.request!,
      result: { type: "retryable", code: "unavailable" },
    });
    expect(
      submissionTransition(loan, failed.state, { type: "retry" }).request
        ?.attempt,
    ).toBe(begun.request?.attempt);
    expect(() =>
      submissionTransition(loan, failed.state, {
        type: "submit",
        answers: loanAnswers,
        attemptId: "attempt-1",
      }),
    ).toThrow("new attempt ID");
    const edited = submissionTransition(loan, failed.state, {
      type: "submit",
      answers: { ...loanAnswers, equipment: "projector" },
      attemptId: "attempt-2",
    });
    expect(edited.request?.attempt.payload.equipment).toBe("projector");
    expect(
      submissionTransition(loan, edited.state, {
        type: "resolve",
        request: begun.request!,
        result: { type: "success", receiptId: "stale" },
      }).state,
    ).toBe(edited.state);
  });

  it("does not resend server validation failures unchanged", () => {
    const begun = start();
    const failed = submissionTransition(loan, begun.state, {
      type: "resolve",
      request: begun.request!,
      result: { type: "validation", code: "dates_unavailable" },
    });
    expect(failed.state).toMatchObject({
      status: "failed",
      failure: { type: "validation", code: "dates_unavailable" },
    });
    expect(
      submissionTransition(loan, failed.state, { type: "retry" }).request,
    ).toBeNull();
  });

  it("rejects unusable attempt IDs before transport", () => {
    for (const id of ["", "space key", "a".repeat(129)])
      expect(() => start(id)).toThrow("Invalid submission attempt ID");
  });
});
