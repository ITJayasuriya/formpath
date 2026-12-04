import assert from "node:assert/strict";
import { renderToString } from "react-dom/server";
import {
  prepareSubmission,
  submissionTransition,
  type SubmissionAdapter,
  type SubmissionState,
} from "@formpath-internal/core";
import { Consumer } from "./main.js";
import { answers, definition } from "./flow.js";

assert.equal(typeof window, "undefined");
assert.deepEqual(prepareSubmission(definition, answers), {
  status: "valid",
  payload: { role: "welcome" },
});
const html = renderToString(<Consumer />);
assert.match(html, /Packed consumer/);
assert.equal(renderToString(<Consumer />), html);
// @ts-expect-error private subpath must be absent from declarations
await assert.rejects(import("@formpath-internal/core/src/definition.js"), {
  code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
});
console.log(
  "Packed ESM, hidden payload and deterministic React server render passed",
);

for (const name of [
  "@formpath-internal/core",
  "@formpath-internal/react",
  "zod",
  "react",
  "react-dom",
  "typescript",
  "vite",
]) {
  assert(
    import.meta
      .resolve(name)
      .startsWith(new URL("../node_modules/", import.meta.url).href),
    `${name} escaped consumer isolation`,
  );
}

// Exercise only installed public exports, emitted declarations and immutable requests.
const idle: SubmissionState = { status: "idle", sequence: 0 };
const adapter: SubmissionAdapter = async (attempt) => ({
  type: "success",
  receiptId: `demo-${attempt.id}`,
});
const started = submissionTransition(definition, idle, {
  type: "submit",
  answers,
  attemptId: "packed-1",
});
assert(started.request);
assert.deepEqual(started.request.attempt.payload, { role: "welcome" });
assert(Object.isFrozen(started.request.attempt.payload));
const completed = submissionTransition(definition, started.state, {
  type: "resolve",
  request: started.request,
  result: await adapter(started.request.attempt),
});
assert.equal(completed.state.status, "succeeded");
if (completed.state.status === "succeeded")
  assert.equal(completed.state.receiptId, "demo-packed-1");
console.log("Packed submission exports, types and adapter contract passed");

const { exportDraft, importDraft } = await import("@formpath-internal/core");
const { createBrowserDraftStore } = await import("@formpath-internal/react");
const packedDraft = {
  flowId: definition.id,
  schemaVersion: definition.version,
  answers,
  activeStepId: null,
  updatedAt: "2026-12-02T00:00:00Z",
};
assert.equal(
  importDraft(definition, exportDraft(definition, packedDraft)).status,
  "ready",
);
const store = createBrowserDraftStore(
  definition,
  "packed",
  {
    getItem() {
      return null;
    },
    setItem() {
      throw new Error("must remain unused without locks");
    },
  },
  undefined,
);
assert.equal(store.read().status, "read");
assert.deepEqual(await store.write(null, packedDraft), {
  status: "unavailable",
});
console.log(
  "Packed draft declarations, round-trip and SSR-safe capability boundary passed",
);

const { exportSubmissionAttempt, importSubmissionAttempt } =
  await import("@formpath-internal/core");
const recovered: import("@formpath-internal/core").SubmissionRecovery =
  importSubmissionAttempt(
    definition,
    exportSubmissionAttempt(definition, started.request.attempt),
  );
assert.equal(recovered.status, "ready");
if (recovered.status !== "ready") throw new Error("Missing packed recovery");
assert.equal(recovered.state.status, "unknown");
assert.equal(recovered.state.attempt.id, "packed-1");
const retry = submissionTransition(definition, recovered.state, {
  type: "retry",
});
assert(retry.request);
assert.deepEqual(retry.request.attempt, started.request.attempt);
assert(Object.isFrozen(retry.request.attempt.payload));
console.log(
  "Packed submission recovery declarations and immutable retry passed",
);

const { createBrowserSubmissionStore } =
  await import("@formpath-internal/react");
const submissionStore = createBrowserSubmissionStore(
  definition,
  "packed",
  {
    getItem() {
      throw new Error("must not read during construction");
    },
    setItem() {
      throw new Error("must not write without locks");
    },
  },
  undefined,
);
const unsaved: import("@formpath-internal/react").SubmissionWrite =
  await submissionStore.stage(null, started.request.attempt);
assert.deepEqual(unsaved, { status: "unavailable" });
assert.deepEqual(await submissionStore.clear("unused"), {
  status: "unavailable",
});
console.log(
  "Packed submission store declarations and SSR-safe construction passed",
);

const { executeSubmission } = await import("@formpath-internal/react");
assert.deepEqual(
  await executeSubmission(adapter, started.request.attempt, 1000),
  {
    type: "success",
    receiptId: "demo-packed-1",
  },
);
assert.deepEqual(
  await executeSubmission(
    () => new Promise(() => {}),
    started.request.attempt,
    5,
  ),
  {
    type: "unknown",
  },
);
console.log("Packed bounded submission execution and Node-safe timers passed");
