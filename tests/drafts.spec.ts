import { expect, test } from "@playwright/test";

test("opt-in drafts serialize real cross-tab writes and preserve clears", async ({
  context,
  page,
}) => {
  await page.goto("/");
  const other = await context.newPage();
  await other.goto("/");
  for (const tab of [page, other]) {
    await tab.evaluate(async () => {
      // Exercise the exported implementation through Vite, with real browser locks/storage.
      const { createBrowserDraftStore } =
        // @ts-expect-error Vite serves this browser-only source import
        await import("/packages/react/src/draftStore.ts");
      const { loan, loanAnswers } =
        // @ts-expect-error Vite serves this synthetic fixture import
        await import("/packages/core/fixtures/flows.ts");
      const store = createBrowserDraftStore(
        loan,
        "browser-test",
        localStorage,
        navigator.locks,
      );
      Object.assign(window, {
        draftTest: {
          store,
          draft: {
            flowId: loan.id,
            schemaVersion: loan.version,
            answers: loanAnswers,
            activeStepId: null,
            updatedAt: "2026-12-02T00:00:00Z",
          },
        },
      });
    });
  }
  const results = await Promise.all(
    [page, other].map((tab) =>
      tab.evaluate(async () => {
        const { store, draft } = window.draftTest;
        return store.write(null, draft);
      }),
    ),
  );
  expect(results.map((result) => result.status).sort()).toEqual([
    "conflict",
    "saved",
  ]);
  const saved = results.find((result) => result.status === "saved");
  if (saved?.status !== "saved") throw new Error("missing saved revision");
  const revision = saved.revision;
  const restored = await other.evaluate(() => window.draftTest.store.read());
  expect(restored).toMatchObject({
    status: "read",
    revision,
    draft: {
      status: "ready",
      migrated: false,
      state: {
        location: { type: "review" },
        answers: { organisationName: "Synthetic workshop" },
      },
    },
  });
  const cleared = await page.evaluate(
    (revision) => window.draftTest.store.write(revision, null),
    revision,
  );
  expect(cleared.status).toBe("saved");
  expect(
    await other.evaluate(
      (revision) =>
        window.draftTest.store.write(revision, window.draftTest.draft),
      revision,
    ),
  ).toMatchObject({ status: "conflict", current: { draft: null } });
  // Quota failure must preserve the last saved copy/tombstone.
  const quota = await page.evaluate(async () => {
    const { store, draft } = window.draftTest;
    const before = localStorage.getItem(store.key);
    const current = store.read();
    if (current.status !== "read") throw new Error("missing snapshot");
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
    try {
      const result = await store.write(current.revision, draft);
      return { result, preserved: localStorage.getItem(store.key) === before };
    } finally {
      Storage.prototype.setItem = original;
    }
  });
  expect(quota).toEqual({ result: { status: "unavailable" }, preserved: true });
});

declare global {
  interface Window {
    draftTest: {
      store: ReturnType<
        typeof import("../packages/react/src/draftStore.js").createBrowserDraftStore
      >;
      draft: import("../packages/core/src/drafts.js").DraftEnvelope;
    };
  }
}
