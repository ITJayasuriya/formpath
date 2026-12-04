import { describe, expect, it } from "vitest";
import { loan, loanAnswers, volunteer } from "../fixtures/flows";
import { createSubmissionServer } from "../fixtures/submission-server";
import {
  exportSubmissionAttempt,
  importSubmissionAttempt,
} from "./submission-recovery";
import { submissionTransition } from "./submission";

const begin = () =>
  submissionTransition(
    loan,
    { status: "idle", sequence: 0 },
    {
      type: "submit",
      answers: loanAnswers,
      attemptId: "saved-attempt-1",
    },
  );

describe("durable submission attempt boundary", () => {
  it("recovers acceptance across reload without a second server application", () => {
    const server = createSubmissionServer(loan);
    const started = begin();
    const request = started.request!;
    const saved = exportSubmissionAttempt(loan, request.attempt);
    const receipt = server.submit(request.attempt); // response lost, page closes
    const restored = importSubmissionAttempt(loan, saved);
    expect(restored.status).toBe("ready");
    if (restored.status !== "ready") throw new Error("restore failed");
    expect(restored.state.status).toBe("unknown");
    expect(
      submissionTransition(loan, restored.state, {
        type: "submit",
        answers: { ...loanAnswers, equipment: "projector" },
        attemptId: "different",
      }).request,
    ).toBeNull();
    const retry = submissionTransition(loan, restored.state, { type: "retry" });
    expect(retry.request!.attempt).toEqual(request.attempt);
    expect(
      submissionTransition(loan, retry.state, {
        type: "resolve",
        request,
        result: receipt,
      }).state.status,
    ).toBe("submitting"); // pre-reload call cannot settle new state
    const resolved = submissionTransition(loan, retry.state, {
      type: "resolve",
      request: retry.request!,
      result: server.submit(retry.request!.attempt),
    });
    expect(resolved.state).toMatchObject({
      status: "succeeded",
      receiptId: "demo-receipt-1",
    });
    expect(server.acceptedCount).toBe(1);
  });

  it("can retry an attempt saved before transport ever reached the server", () => {
    const server = createSubmissionServer(loan);
    const restored = importSubmissionAttempt(
      loan,
      exportSubmissionAttempt(loan, begin().request!.attempt),
    );
    if (restored.status !== "ready") throw new Error("restore failed");
    const retry = submissionTransition(loan, restored.state, { type: "retry" });
    expect(server.submit(retry.request!.attempt).type).toBe("success");
    expect(server.acceptedCount).toBe(1);
  });

  it("rejects malformed metadata, hidden keys, invalid answers and fabricated success", () => {
    const attempt = begin().request!.attempt;
    const invalid = [
      null,
      {},
      { ...attempt, id: "bad key" },
      { ...attempt, flowId: "foreign" },
      { ...attempt, schemaVersion: 2 },
      { ...attempt, status: "succeeded", receiptId: "fake" },
      { ...attempt, payload: {} },
      {
        ...attempt,
        payload: { ...attempt.payload, organisationName: "hidden" },
      },
      { ...attempt, payload: { ...attempt.payload, extra: false } },
      { ...attempt, payload: { ...attempt.payload, endDate: "2025-01-01" } },
      { ...attempt, payload: { ...attempt.payload, equipment: "invalid" } },
      {
        ...attempt,
        payload: { ...attempt.payload, borrower: ["individual"] },
      },
      { ...attempt, payload: JSON.parse('{"__proto__":"bad"}') },
    ];
    for (const input of invalid)
      expect(importSubmissionAttempt(loan, JSON.stringify(input))).toEqual({
        status: "invalid",
      });
    expect(importSubmissionAttempt(loan, "{")).toEqual({ status: "invalid" });
    expect(importSubmissionAttempt(loan, " ".repeat(1_000_001))).toEqual({
      status: "invalid",
    });
  });

  it("accepts reordered keys while preserving false and immutable array values", () => {
    const started = submissionTransition(
      volunteer,
      { status: "idle", sequence: 0 },
      {
        type: "submit",
        answers: { role: "repair", skills: ["electronics"], available: false },
        attemptId: "volunteer-saved",
      },
    );
    const attempt = started.request!.attempt;
    const restored = importSubmissionAttempt(
      volunteer,
      JSON.stringify({
        ...attempt,
        payload: Object.fromEntries(Object.entries(attempt.payload).reverse()),
      }),
    );
    if (restored.status !== "ready") throw new Error("restore failed");
    expect(restored.state.attempt).toEqual(attempt);
    expect(Object.isFrozen(restored.state.attempt)).toBe(true);
    expect(Object.isFrozen(restored.state.attempt.payload)).toBe(true);
    for (const value of Object.values(restored.state.attempt.payload))
      if (Array.isArray(value)) expect(Object.isFrozen(value)).toBe(true);
  });

  it("rejects oversized exports without silently truncating the sent payload", () => {
    const attempt = begin().request!.attempt;
    expect(() =>
      exportSubmissionAttempt(loan, {
        ...attempt,
        payload: { ...attempt.payload, organisationName: "x".repeat(10001) },
      }),
    ).toThrow("Invalid submission attempt");
  });
});
