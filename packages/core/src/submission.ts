import { z } from "zod";
import type { Answers, FlowDefinition } from "./definition.js";
import { prepareSubmission, type ValidationError } from "./path.js";

const code = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
const resultSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("success"),
    receiptId: z.string().min(1).max(256),
  }),
  z.strictObject({ type: z.literal("validation"), code }),
  z.strictObject({ type: z.literal("retryable"), code }),
  z.strictObject({ type: z.literal("unknown") }),
]);
export type SubmissionResult = z.infer<typeof resultSchema>;
export type SubmissionAttempt = Readonly<{
  id: string;
  flowId: string;
  schemaVersion: number;
  payload: Readonly<Record<string, string | boolean | readonly string[]>>;
}>;
/** The sequence identifies a transport call; the attempt ID identifies the logical submission. */
export type SubmissionRequest = Readonly<{
  sequence: number;
  attempt: SubmissionAttempt;
}>;
export type SubmissionAdapter = (
  attempt: SubmissionAttempt,
) => Promise<SubmissionResult>;
export type SubmissionState =
  | { status: "idle"; sequence: number }
  | { status: "submitting"; sequence: number; attempt: SubmissionAttempt }
  | { status: "unknown"; sequence: number; attempt: SubmissionAttempt }
  | {
      status: "failed";
      sequence: number;
      attempt: SubmissionAttempt;
      failure: Extract<SubmissionResult, { type: "validation" | "retryable" }>;
    }
  | {
      status: "succeeded";
      sequence: number;
      attempt: SubmissionAttempt;
      receiptId: string;
    };
export type SubmissionEvent =
  | { type: "submit"; answers: Answers; attemptId: string }
  | { type: "retry" }
  | { type: "resolve"; request: SubmissionRequest; result: unknown };
export type SubmissionTransition = {
  state: SubmissionState;
  request: SubmissionRequest | null;
  errors: ValidationError[];
};

/** Dispatch synchronously, then execute only the returned request in the application. */
export function submissionTransition(
  flow: FlowDefinition,
  state: SubmissionState,
  event: SubmissionEvent,
): SubmissionTransition {
  const unchanged: SubmissionTransition = { state, request: null, errors: [] };
  const send = (attempt: SubmissionAttempt): SubmissionTransition => {
    const sequence = state.sequence + 1;
    return {
      state: { status: "submitting", sequence, attempt },
      request: { sequence, attempt },
      errors: [],
    };
  };
  switch (event.type) {
    case "submit": {
      if (state.status !== "idle" && state.status !== "failed")
        return unchanged;
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(event.attemptId))
        throw new Error("Invalid submission attempt ID");
      if (state.status === "failed" && state.attempt.id === event.attemptId)
        throw new Error(
          "A new submission requires a new attempt ID; use retry for the existing payload",
        );
      const prepared = prepareSubmission(flow, event.answers);
      if (prepared.status === "invalid")
        return { ...unchanged, errors: prepared.errors };
      for (const value of Object.values(prepared.payload))
        if (Array.isArray(value)) Object.freeze(value);
      return send(
        Object.freeze({
          id: event.attemptId,
          flowId: flow.id,
          schemaVersion: flow.version,
          payload: Object.freeze(prepared.payload),
        }),
      );
    }
    case "retry":
      return state.status === "unknown" ||
        (state.status === "failed" && state.failure.type === "retryable")
        ? send(state.attempt)
        : unchanged;
    case "resolve": {
      if (
        state.status !== "submitting" ||
        event.request.sequence !== state.sequence ||
        event.request.attempt !== state.attempt
      )
        return unchanged;
      // A malformed response cannot establish whether the server accepted anything.
      const parsed = resultSchema.safeParse(event.result);
      const result = parsed.success
        ? parsed.data
        : { type: "unknown" as const };
      const base = { sequence: state.sequence, attempt: state.attempt };
      switch (result.type) {
        case "success":
          return {
            ...unchanged,
            state: {
              ...base,
              status: "succeeded",
              receiptId: result.receiptId,
            },
          };
        case "unknown":
          return { ...unchanged, state: { ...base, status: "unknown" } };
        case "validation":
        case "retryable":
          return {
            ...unchanged,
            state: { ...base, status: "failed", failure: result },
          };
      }
    }
  }
}
