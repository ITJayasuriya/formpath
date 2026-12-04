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
    const { submissionTransition } =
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
    const { createBrowserSubmissionStore } =
      // @ts-expect-error Vite browser-only source import
      await import("/packages/react/src/submissionStore.ts");
    const store = createBrowserSubmissionStore(
      loan,
      "recovery-test",
      localStorage,
      navigator.locks,
    );
    // Write-ahead: no transport until storage has succeeded.
    const saved = await store.stage(null, request.attempt);
    if (saved.status !== "saved") throw new Error("Attempt was not saved");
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
    // Load the reducer before the offline action; reload clears module state.
    // @ts-expect-error Vite browser-only source import
    await import("/packages/core/src/index.ts");
    // @ts-expect-error Vite synthetic fixture import
    const { loan } = await import("/packages/core/fixtures/flows.ts");
    const { createBrowserSubmissionStore } =
      // @ts-expect-error Vite browser-only source import
      await import("/packages/react/src/submissionStore.ts");
    return createBrowserSubmissionStore(
      loan,
      "recovery-test",
      localStorage,
      navigator.locks,
    ).read();
  });
  expect(restored).toMatchObject({
    status: "read",
    pending: { status: "unknown", attempt: { id: "reload-browser-1" } },
  });
  await context.setOffline(true);
  const offline = await page.evaluate(async () => {
    const { submissionTransition } =
      // @ts-expect-error Vite browser-only source import (already loaded before going offline)
      await import("/packages/core/src/index.ts");
    // @ts-expect-error Vite synthetic fixture import
    const { loan } = await import("/packages/core/fixtures/flows.ts");
    const { createBrowserSubmissionStore } =
      // @ts-expect-error Vite browser-only source import
      await import("/packages/react/src/submissionStore.ts");
    const restored = createBrowserSubmissionStore(
      loan,
      "recovery-test",
      localStorage,
      navigator.locks,
    ).read();
    if (restored.status !== "read" || !restored.pending)
      throw new Error("missing attempt");
    const retry = submissionTransition(loan, restored.pending, {
      type: "retry",
    });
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
    const { submissionTransition } =
      // @ts-expect-error Vite browser-only source import
      await import("/packages/core/src/index.ts");
    // @ts-expect-error Vite synthetic fixture import
    const { loan } = await import("/packages/core/fixtures/flows.ts");
    const { createBrowserSubmissionStore } =
      // @ts-expect-error Vite browser-only source import
      await import("/packages/react/src/submissionStore.ts");
    const restored = createBrowserSubmissionStore(
      loan,
      "recovery-test",
      localStorage,
      navigator.locks,
    ).read();
    if (restored.status !== "read" || !restored.pending)
      throw new Error("missing attempt");
    const retry = submissionTransition(loan, restored.pending, {
      type: "retry",
    });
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

test("write-ahead store excludes competing tabs and guards clear with real Web Locks", async ({
  page,
  context,
}) => {
  await page.goto("/");
  const peer = await context.newPage();
  await peer.goto("/");
  async function stage(tab: typeof page, id: string) {
    return tab.evaluate(async (attemptId) => {
      const { createBrowserSubmissionStore } =
        // @ts-expect-error Vite browser-only source import
        await import("/packages/react/src/submissionStore.ts");
      const { submissionTransition } =
        // @ts-expect-error Vite browser-only source import
        await import("/packages/core/src/index.ts");
      const { loan, loanAnswers } =
        // @ts-expect-error Vite synthetic fixture import
        await import("/packages/core/fixtures/flows.ts");
      const store = createBrowserSubmissionStore(
        loan,
        "concurrent-test",
        localStorage,
        navigator.locks,
      );
      const begun = submissionTransition(
        loan,
        { status: "idle", sequence: 0 },
        { type: "submit", answers: loanAnswers, attemptId },
      );
      return store.stage(null, begun.request!.attempt);
    }, id);
  }
  const writes = await Promise.all([
    stage(page, "first-tab"),
    stage(peer, "second-tab"),
  ]);
  expect(writes.map((w) => w.status).sort()).toEqual(["conflict", "saved"]);
  const result = await page.evaluate(async () => {
    const { createBrowserSubmissionStore } =
      // @ts-expect-error Vite browser-only source import
      await import("/packages/react/src/submissionStore.ts");
    const { loan } =
      // @ts-expect-error Vite synthetic fixture import
      await import("/packages/core/fixtures/flows.ts");
    const store = createBrowserSubmissionStore(
      loan,
      "concurrent-test",
      localStorage,
      navigator.locks,
    );
    const read = store.read();
    if (read.status !== "read" || !read.pending || !read.revision)
      throw new Error("Missing saved attempt");
    const replacement = await store.stage(read.revision, read.pending.attempt);
    const cleared = await store.clear(read.revision);
    if (cleared.status !== "saved") throw new Error("Clear failed");
    const staleStage = await store.stage(read.revision, read.pending.attempt);
    const newStage = await store.stage(cleared.revision, {
      ...read.pending.attempt,
      id: "new-attempt",
    });
    const staleClear = await store.clear(read.revision);
    const blocked = createBrowserSubmissionStore(
      loan,
      "denied",
      {
        getItem: () => null,
        setItem() {
          throw new Error("quota");
        },
      },
      navigator.locks,
    );
    const quota = await blocked.stage(null, read.pending.attempt);
    return {
      replacement: replacement.status,
      staleStage: staleStage.status,
      newStage: newStage.status,
      staleClear: staleClear.status,
      quota: quota.status,
      pending: store.read(),
    };
  });
  expect(result).toMatchObject({
    replacement: "conflict",
    staleStage: "conflict",
    newStage: "saved",
    staleClear: "conflict",
    quota: "unavailable",
    pending: {
      status: "read",
      pending: { status: "unknown", attempt: { id: "new-attempt" } },
    },
  });
  await peer.close();
});

test("transport deadline preserves an accepted attempt for identical browser replay", async ({
  page,
}) => {
  const server = createSubmissionServer(loan);
  const requests: unknown[] = [];
  let release!: () => void;
  const heldResponse = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/deadline-submit", async (route) => {
    const attempt: unknown = route.request().postDataJSON();
    requests.push(attempt);
    const result = server.submit(attempt);
    if (requests.length === 1) await heldResponse;
    await route.fulfill({ json: result });
  });
  await page.goto("/");
  try {
    const statuses = await page.evaluate(async () => {
      const { executeSubmission } =
        // @ts-expect-error Vite browser-only source import
        await import("/packages/react/src/executeSubmission.ts");
      const { submissionTransition } =
        // @ts-expect-error Vite browser-only source import
        await import("/packages/core/src/index.ts");
      const { loan, loanAnswers } =
        // @ts-expect-error Vite synthetic fixture import
        await import("/packages/core/fixtures/flows.ts");
      const adapter = async (attempt: unknown) => {
        const response = await fetch("/deadline-submit", {
          method: "POST",
          body: JSON.stringify(attempt),
        });
        return response.json();
      };
      const begun = submissionTransition(
        loan,
        { status: "idle", sequence: 0 },
        {
          type: "submit",
          answers: loanAnswers,
          attemptId: "browser-deadline",
        },
      );
      const request = begun.request!;
      const uncertain = submissionTransition(loan, begun.state, {
        type: "resolve",
        request,
        result: await executeSubmission(adapter, request.attempt, 500),
      });
      const retry = submissionTransition(loan, uncertain.state, {
        type: "retry",
      });
      const replay = retry.request!;
      const confirmed = submissionTransition(loan, retry.state, {
        type: "resolve",
        request: replay,
        result: await executeSubmission(adapter, replay.attempt, 5000),
      });
      return { first: uncertain.state.status, final: confirmed.state.status };
    });
    expect(statuses).toEqual({ first: "unknown", final: "succeeded" });
    expect(requests).toHaveLength(2);
    expect(requests[1]).toEqual(requests[0]);
    expect(server.acceptedCount).toBe(1);
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
  }
});
