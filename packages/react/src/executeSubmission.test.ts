import { afterEach, describe, expect, it, vi } from "vitest";
import {
  submissionTransition,
  type SubmissionResult,
} from "@formpath-internal/core";
import { loan, loanAnswers } from "../../core/fixtures/flows";
import { createSubmissionServer } from "../../core/fixtures/submission-server";
import { executeSubmission } from "./executeSubmission";

const begin = () =>
  submissionTransition(
    loan,
    { status: "idle", sequence: 0 },
    { type: "submit", answers: loanAnswers, attemptId: "timeout-attempt" },
  );
afterEach(() => vi.useRealTimers());

describe("bounded submission execution", () => {
  it("leaves a hanging accepted attempt unknown and replays the identical snapshot", async () => {
    vi.useFakeTimers();
    const server = createSubmissionServer(loan);
    const begun = begin();
    const request = begun.request!;
    let completeLate!: () => void;
    const adapter = vi.fn((attempt: typeof request.attempt) => {
      const result = server.submit(attempt);
      if (adapter.mock.calls.length === 1)
        return new Promise<SubmissionResult>((resolve) => {
          completeLate = () => resolve(result);
        });
      return Promise.resolve(result);
    });
    const settled = vi.fn();
    const pending = executeSubmission(adapter, request.attempt, 500).then(
      (result) => {
        settled();
        return result;
      },
    );
    await vi.advanceTimersByTimeAsync(499);
    expect(server.acceptedCount).toBe(1);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    const unknown = submissionTransition(loan, begun.state, {
      type: "resolve",
      request,
      result: await pending,
    });
    expect(unknown.state.status).toBe("unknown");
    expect(
      submissionTransition(loan, unknown.state, {
        type: "submit",
        answers: loanAnswers,
        attemptId: "replacement",
      }).request,
    ).toBeNull();
    const retry = submissionTransition(loan, unknown.state, { type: "retry" });
    const replay = retry.request!;
    expect(replay.attempt).toBe(request.attempt);
    const confirmed = submissionTransition(loan, retry.state, {
      type: "resolve",
      request: replay,
      result: await executeSubmission(adapter, replay.attempt, 500),
    });
    expect(confirmed.state).toMatchObject({
      status: "succeeded",
      receiptId: "demo-receipt-1",
    });
    completeLate();
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ type: "unknown" });
    expect(server.acceptedCount).toBe(1);
    expect(adapter).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears timers on settlement and converts throws and rejections to unknown", async () => {
    vi.useFakeTimers();
    const attempt = begin().request!.attempt;
    const results: SubmissionResult[] = [
      { type: "success", receiptId: "demo" },
      { type: "validation", code: "rejected" },
      { type: "retryable", code: "busy" },
      { type: "unknown" },
    ];
    for (const result of results) {
      expect(await executeSubmission(async () => result, attempt, 500)).toBe(
        result,
      );
      expect(vi.getTimerCount()).toBe(0);
    }
    for (const adapter of [
      () => {
        throw new Error("sync");
      },
      () => Promise.reject(new Error("transport")),
    ]) {
      expect(await executeSubmission(adapter, attempt, 500)).toEqual({
        type: "unknown",
      });
      expect(vi.getTimerCount()).toBe(0);
    }
  });

  it("observes a rejection after timeout without a second result", async () => {
    vi.useFakeTimers();
    let reject!: (error: Error) => void;
    const pending = executeSubmission(
      () =>
        new Promise((_, fail) => {
          reject = fail;
        }),
      begin().request!.attempt,
      10,
    );
    await vi.advanceTimersByTimeAsync(10);
    expect(await pending).toEqual({ type: "unknown" });
    reject(new Error("late failure"));
    await vi.runAllTimersAsync();
    expect(await pending).toEqual({ type: "unknown" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects invalid timer ranges before invoking transport", async () => {
    const adapter = vi.fn(async (): Promise<SubmissionResult> => ({
      type: "unknown",
    }));
    for (const timeout of [0, -1, NaN, Infinity, 0.5, 2_147_483_648])
      await expect(
        executeSubmission(adapter, begin().request!.attempt, timeout),
      ).rejects.toThrow(RangeError);
    expect(adapter).not.toHaveBeenCalled();
  });
});
