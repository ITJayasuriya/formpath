import { expect, test } from "@playwright/test";
import { loan } from "../packages/core/fixtures/flows";
import { createSubmissionServer } from "../packages/core/fixtures/submission-server";

test("saved attempt survives reload and offline retry without duplicate acceptance", async ({
  page,
  context,
}) => {
  const server = createSubmissionServer(loan);
  const requests: unknown[] = [];
  await page.route("**/synthetic-submit", async (route) => {
    const attempt: unknown = route.request().postDataJSON();
    requests.push(attempt);
    const result = server.submit(attempt);
    if (requests.length === 1)
      await route.abort("failed"); // accepted, response lost
    else await route.fulfill({ json: result });
  });
  await page.goto("/");
  const first = await page.evaluate(async () => {
    const { submissionTransition, exportSubmissionAttempt } =
      // @ts-expect-error Vite browser-only source import
      await import("/packages/core/src/index.ts");
    const { loan, loanAnswers } =
      // @ts-expect-error Vite synthetic fixture import
      await import("/packages/core/fixtures/flows.ts");
    const begun = submissionTransition(
      loan,
      { status: "idle", sequence: 0 },
      {
        type: "submit",
        answers: loanAnswers,
        attemptId: "reload-browser-1",
      },
    );
    const request = begun.request!;
    // Write-ahead: no transport until storage has succeeded.
    localStorage.setItem(
      "submission-fixture",
      exportSubmissionAttempt(loan, request.attempt),
    );
    const result = await fetch("/synthetic-submit", {
      method: "POST",
      body: JSON.stringify(request.attempt),
    })
      .then((response) => response.json())
      .catch(() => ({ type: "unknown" }));
    return submissionTransition(loan, begun.state, {
      type: "resolve",
      request,
      result,
    }).state.status;
  });
  expect(first).toBe("unknown");
  expect(server.acceptedCount).toBe(1);
  await page.reload();
  const restored = await page.evaluate(async () => {
    const { importSubmissionAttempt } =
      // @ts-expect-error Vite browser-only source import
      await import("/packages/core/src/index.ts");
    // @ts-expect-error Vite synthetic fixture import
    const { loan } = await import("/packages/core/fixtures/flows.ts");
    return importSubmissionAttempt(
      loan,
      localStorage.getItem("submission-fixture")!,
    );
  });
  expect(restored).toMatchObject({
    status: "ready",
    state: { status: "unknown", attempt: { id: "reload-browser-1" } },
  });
  await context.setOffline(true);
  const offline = await page.evaluate(async () => {
    const { submissionTransition, importSubmissionAttempt } =
      // @ts-expect-error Vite browser-only source import (already loaded before going offline)
      await import("/packages/core/src/index.ts");
    // @ts-expect-error Vite synthetic fixture import
    const { loan } = await import("/packages/core/fixtures/flows.ts");
    const restored = importSubmissionAttempt(
      loan,
      localStorage.getItem("submission-fixture")!,
    );
    if (restored.status !== "ready") throw new Error("missing attempt");
    const retry = submissionTransition(loan, restored.state, { type: "retry" });
    const request = retry.request!;
    const result = await fetch("/offline-probe", {
      method: "POST",
      body: JSON.stringify(request.attempt),
    })
      .then((response) => response.json())
      .catch(() => ({ type: "unknown" }));
    return submissionTransition(loan, retry.state, {
      type: "resolve",
      request,
      result,
    }).state;
  });
  expect(offline).toMatchObject({
    status: "unknown",
    attempt: { id: "reload-browser-1" },
  });
  expect(server.acceptedCount).toBe(1);
  await context.setOffline(false);
  const recovered = await page.evaluate(async () => {
    const { submissionTransition, importSubmissionAttempt } =
      // @ts-expect-error Vite browser-only source import
      await import("/packages/core/src/index.ts");
    // @ts-expect-error Vite synthetic fixture import
    const { loan } = await import("/packages/core/fixtures/flows.ts");
    const restored = importSubmissionAttempt(
      loan,
      localStorage.getItem("submission-fixture")!,
    );
    if (restored.status !== "ready") throw new Error("missing attempt");
    const retry = submissionTransition(loan, restored.state, { type: "retry" });
    const request = retry.request!;
    const response = await fetch("/synthetic-submit", {
      method: "POST",
      body: JSON.stringify(request.attempt),
    });
    return submissionTransition(loan, retry.state, {
      type: "resolve",
      request,
      result: await response.json(),
    }).state;
  });
  expect(recovered).toMatchObject({
    status: "succeeded",
    receiptId: "demo-receipt-1",
  });
  expect(requests).toHaveLength(2);
  expect(requests[1]).toEqual(requests[0]);
  expect(server.acceptedCount).toBe(1);
});
