import { createHash } from "node:crypto";
import { z } from "zod";
import type { FlowDefinition } from "../src/definition";
import { prepareSubmission } from "../src/path";
import type { SubmissionResult } from "../src/submission";

const attemptSchema = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  flowId: z.string(),
  schemaVersion: z.number().int().positive(),
  payload: z.record(
    z.string(),
    z.union([z.string(), z.boolean(), z.array(z.string())]),
  ),
});
const canonical = (payload: object) =>
  JSON.stringify(
    Object.entries(payload).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );

/** Synthetic single-process test server; deliberately excluded from published packages. */
export function createSubmissionServer(flow: FlowDefinition) {
  const receipts = new Map<string, { hash: string; receiptId: string }>();
  return {
    get acceptedCount() {
      return receipts.size;
    },
    submit(input: unknown): SubmissionResult {
      const parsed = attemptSchema.safeParse(input);
      if (!parsed.success)
        return { type: "validation", code: "invalid_request" };
      const attempt = parsed.data;
      if (attempt.flowId !== flow.id || attempt.schemaVersion !== flow.version)
        return { type: "validation", code: "wrong_definition" };
      const prepared = prepareSubmission(flow, attempt.payload);
      if (
        prepared.status === "invalid" ||
        canonical(prepared.payload) !== canonical(attempt.payload)
      )
        return { type: "validation", code: "invalid_payload" };
      const hash = createHash("sha256")
        .update(canonical(prepared.payload))
        .digest("hex");
      const existing = receipts.get(attempt.id);
      if (existing)
        return existing.hash === hash
          ? { type: "success", receiptId: existing.receiptId }
          : { type: "validation", code: "attempt_payload_conflict" };
      // No await between lookup and insert: this fixture's transaction is synchronous.
      const receiptId = `demo-receipt-${receipts.size + 1}`;
      receipts.set(attempt.id, { hash, receiptId });
      return { type: "success", receiptId };
    },
  };
}
