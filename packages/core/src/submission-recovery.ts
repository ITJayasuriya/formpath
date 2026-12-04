import { z } from "zod";
import type { FlowDefinition } from "./definition.js";
import {
  submissionTransition,
  type SubmissionAttempt,
  type SubmissionState,
} from "./submission.js";

const attemptSchema = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  flowId: z.string().min(1).max(64),
  schemaVersion: z.number().int().positive(),
  payload: z.record(
    z.string().regex(/^[a-z][a-zA-Z0-9-]{0,63}$/),
    z.union([
      z.string().max(10000),
      z.boolean(),
      z.array(z.string().max(1000)).max(100),
    ]),
  ),
});
export type SubmissionRecovery =
  | { status: "ready"; state: Extract<SubmissionState, { status: "unknown" }> }
  | { status: "invalid" };

/** Local data never proves acceptance. Restore only the immutable attempt, as unknown. */
export function importSubmissionAttempt(
  flow: FlowDefinition,
  json: string,
): SubmissionRecovery {
  if (json.length > 1_000_000) return { status: "invalid" };
  try {
    const parsed = attemptSchema.safeParse(JSON.parse(json));
    if (
      !parsed.success ||
      parsed.data.flowId !== flow.id ||
      parsed.data.schemaVersion !== flow.version
    )
      return { status: "invalid" };
    const saved = parsed.data;
    const begun = submissionTransition(
      flow,
      { status: "idle", sequence: 0 },
      { type: "submit", answers: saved.payload, attemptId: saved.id },
    );
    if (!begun.request) return { status: "invalid" };
    const attempt = begun.request.attempt;
    // Reject hidden/unknown keys instead of silently changing an already-sent payload.
    if (
      Object.keys(saved.payload).length !==
        Object.keys(attempt.payload).length ||
      Object.entries(saved.payload).some(
        ([key, value]) =>
          JSON.stringify(value) !== JSON.stringify(attempt.payload[key]),
      )
    )
      return { status: "invalid" };
    return {
      status: "ready",
      state: { status: "unknown", sequence: 0, attempt },
    };
  } catch {
    return { status: "invalid" };
  }
}

/** Save before transport; storage, consent and locking belong to the application. */
export function exportSubmissionAttempt(
  flow: FlowDefinition,
  attempt: SubmissionAttempt,
): string {
  const json = JSON.stringify(attempt);
  if (importSubmissionAttempt(flow, json).status !== "ready")
    throw new Error("Invalid submission attempt");
  return json;
}
