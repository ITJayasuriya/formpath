// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { loan, loanAnswers } from "../../core/fixtures/flows.js";
import { createBrowserDraftStore } from "./draftStore.js";

const draft = {
  flowId: loan.id,
  schemaVersion: loan.version,
  answers: loanAnswers,
  activeStepId: null,
  updatedAt: "2026-12-02T00:00:00Z",
};
beforeEach(() => localStorage.clear());
it("does not access browser state on construction and refuses unlocked writes", async () => {
  const store = createBrowserDraftStore(loan, "test", localStorage, undefined);
  expect(store.read()).toEqual({ status: "read", revision: null, draft: null });
  expect(await store.write(null, draft)).toEqual({ status: "unavailable" });
  expect(localStorage.length).toBe(0);
});
it("keeps malformed storage untouched", async () => {
  const store = createBrowserDraftStore(loan, "test", localStorage, undefined);
  localStorage.setItem(store.key, '{"revision":false,"draft":null}');
  expect(store.read()).toEqual({ status: "invalid" });
  expect(await store.write(null, draft)).toEqual({ status: "unavailable" });
  expect(localStorage.getItem(store.key)).toBe(
    '{"revision":false,"draft":null}',
  );
});
it("contains blocked-storage errors without touching the form", () => {
  const storage = {
    getItem() {
      throw new Error("blocked");
    },
    setItem() {},
  };
  expect(
    createBrowserDraftStore(loan, "test", storage, undefined).read(),
  ).toEqual({ status: "unavailable" });
});
