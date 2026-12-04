// @vitest-environment jsdom
import { expect, it } from "vitest";
import { loan, loanAnswers } from "../../core/fixtures/flows.js";
import { submissionTransition } from "@formpath-internal/core";
import { createBrowserDraftStore } from "./draftStore.js";
import { createBrowserSubmissionStore } from "./submissionStore.js";

const begun = submissionTransition(
  loan,
  { status: "idle", sequence: 0 },
  {
    type: "submit",
    answers: loanAnswers,
    attemptId: "store-test",
  },
);
if (!begun.request) throw new Error("Invalid fixture");
const attempt = begun.request.attempt;
const revision = "11111111-1111-1111-1111-111111111111";

it("constructs without storage access and refuses writes without cross-tab exclusion", async () => {
  let reads = 0;
  const store = createBrowserSubmissionStore(
    loan,
    "test",
    {
      getItem() {
        reads++;
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("must not write");
      },
    },
    undefined,
  );
  expect(reads).toBe(0);
  expect(await store.stage(null, attempt)).toEqual({ status: "unavailable" });
  expect(await store.clear(revision)).toEqual({ status: "unavailable" });
  expect(reads).toBe(0);
  expect(store.read()).toEqual({ status: "unavailable" });
});

it("restores only unknown and preserves malformed or incompatible pending metadata", () => {
  let raw: string | null = null;
  const store = createBrowserSubmissionStore(
    loan,
    "test",
    {
      getItem: () => raw,
      setItem() {
        throw new Error("read must not write");
      },
    },
    undefined,
  );
  expect(store.read()).toEqual({
    status: "read",
    revision: null,
    pending: null,
  });
  for (const bad of [
    "{",
    JSON.stringify({ revision, attempt: false }),
    JSON.stringify({
      revision,
      attempt: JSON.stringify({ ...attempt, schemaVersion: 999 }),
    }),
    JSON.stringify({
      revision,
      attempt: JSON.stringify({
        ...attempt,
        payload: { ...attempt.payload, unknown: "hidden" },
      }),
    }),
  ]) {
    raw = bad;
    expect(store.read()).toEqual({ status: "invalid" });
    expect(raw).toBe(bad);
  }
  raw = JSON.stringify({ revision, attempt: JSON.stringify(attempt) });
  const restored = store.read();
  expect(restored.status).toBe("read");
  if (restored.status !== "read") throw new Error("Missing recovery");
  expect(restored.pending?.status).toBe("unknown");
  expect(restored.pending?.attempt).toEqual(attempt);
  expect(Object.isFrozen(restored.pending?.attempt.payload)).toBe(true);
  raw = JSON.stringify({ revision, attempt: null });
  expect(store.read()).toEqual({ status: "read", revision, pending: null });
});

it("cannot collide with an answer draft namespace", () => {
  const storage = { getItem: () => null, setItem() {} };
  const attempts = createBrowserSubmissionStore(
    loan,
    "test",
    storage,
    undefined,
  );
  const drafts = createBrowserDraftStore(
    loan,
    "submission:test",
    storage,
    undefined,
  );
  expect(attempts.key).not.toBe(drafts.key);
});
