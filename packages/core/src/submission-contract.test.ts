import { describe, expect, it } from "vitest";
import { loan, loanAnswers } from "../fixtures/flows";
import { createSubmissionServer } from "../fixtures/submission-server";
import { submissionTransition, type SubmissionAdapter } from "./submission";

const begin = () =>
  submissionTransition(
    loan,
    { status: "idle", sequence: 0 },
    {
      type: "submit",
      answers: loanAnswers,
      attemptId: "synthetic-attempt-1",
    },
  );

describe("reference server submission contract", () => {
  it("recovers accepted-but-response-lost using the same logical attempt", async () => {
    const server = createSubmissionServer(loan);
    let loseResponse = true;
    const adapter: SubmissionAdapter = async (attempt) => {
      const result = server.submit(attempt);
      if (loseResponse) {
        loseResponse = false;
        throw new Error("simulated response loss");
      }
      return result;
    };
    const begun = begin();
    const request = begun.request!;
    const result = await adapter(request.attempt).catch(() => ({
      type: "unknown",
    }));
    const uncertain = submissionTransition(loan, begun.state, {
      type: "resolve",
      request,
      result,
    });
    expect(server.acceptedCount).toBe(1);
    expect(uncertain.state.status).toBe("unknown");
    const retry = submissionTransition(loan, uncertain.state, {
      type: "retry",
    });
    const retriedRequest = retry.request!;
    const confirmed = submissionTransition(loan, retry.state, {
      type: "resolve",
      request: retriedRequest,
      result: await adapter(retriedRequest.attempt),
    });
    expect(confirmed.state).toMatchObject({
      status: "succeeded",
      receiptId: "demo-receipt-1",
    });
    expect(server.acceptedCount).toBe(1);
  });

  it("returns one receipt for concurrent calls and reordered object keys", async () => {
    const server = createSubmissionServer(loan);
    const attempt = begin().request!.attempt;
    const reordered = {
      ...attempt,
      payload: Object.fromEntries(Object.entries(attempt.payload).reverse()),
    };
    const results = await Promise.all(
      [attempt, reordered, attempt].map(async (value) => server.submit(value)),
    );
    expect(results).toEqual(
      Array(3).fill({ type: "success", receiptId: "demo-receipt-1" }),
    );
    expect(server.acceptedCount).toBe(1);
  });

  it("rejects reuse of a key for a different valid payload without altering the receipt", () => {
    const server = createSubmissionServer(loan);
    const attempt = begin().request!.attempt;
    const original = server.submit(attempt);
    expect(
      server.submit({
        ...attempt,
        payload: { ...attempt.payload, equipment: "projector" },
      }),
    ).toEqual({ type: "validation", code: "attempt_payload_conflict" });
    expect(server.submit(attempt)).toEqual(original);
    expect(server.acceptedCount).toBe(1);
  });

  it("validates independently and refuses hidden, unknown and wrong-version input", () => {
    const server = createSubmissionServer(loan);
    const attempt = begin().request!.attempt;
    const invalid = [
      null,
      { ...attempt, schemaVersion: 2 },
      { ...attempt, flowId: "other" },
      { ...attempt, payload: {} },
      {
        ...attempt,
        payload: { ...attempt.payload, organisationName: "hidden" },
      },
      { ...attempt, payload: { ...attempt.payload, extra: "unexpected" } },
      { ...attempt, payload: { ...attempt.payload, endDate: "2026-01-01" } },
    ];
    for (const input of invalid)
      expect(server.submit(input).type).toBe("validation");
    expect(server.acceptedCount).toBe(0);
    expect(server.submit(attempt).type).toBe("success");
  });
});
