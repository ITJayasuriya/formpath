import { z } from "zod";
import type { FlowDefinition } from "./definition.js";
import { initialState, transition, type FlowState } from "./navigation.js";

const answer = z.union([
  z.string().max(10000),
  z.boolean(),
  z.array(z.string().max(1000)).max(100),
]);
const envelope = z.strictObject({
  flowId: z.string().min(1).max(64),
  schemaVersion: z.number().int().positive(),
  answers: z.record(z.string().regex(/^[a-z][a-zA-Z0-9-]{0,63}$/), answer),
  activeStepId: z.string().min(1).max(64).nullable(),
  updatedAt: z.iso.datetime(),
});
export type DraftEnvelope = z.infer<typeof envelope>;
export type DraftMigration = (draft: DraftEnvelope) => unknown;
export type DraftRestore =
  | {
      status: "ready";
      draft: DraftEnvelope;
      state: FlowState;
      migrated: boolean;
    }
  | { status: "migration_required"; fromVersion: number; toVersion: number }
  | { status: "invalid" };

/** Bounded JSON import; never restore receipts, edit intent or validation bypasses. */
export function restoreDraft(
  flow: FlowDefinition,
  input: unknown,
  migrate?: DraftMigration,
): DraftRestore {
  const parsed = envelope.safeParse(input);
  if (!parsed.success || parsed.data.flowId !== flow.id)
    return { status: "invalid" };
  let draft = parsed.data;
  const migrated = draft.schemaVersion !== flow.version;
  if (migrated) {
    if (!migrate)
      return {
        status: "migration_required",
        fromVersion: draft.schemaVersion,
        toVersion: flow.version,
      };
    try {
      const result = envelope.safeParse(migrate(draft));
      if (!result.success) return { status: "invalid" };
      draft = result.data;
    } catch {
      return { status: "invalid" };
    }
  }
  if (draft.flowId !== flow.id || draft.schemaVersion !== flow.version)
    return { status: "invalid" };
  const fields = new Map(
    flow.steps.flatMap((step) =>
      step.fields.map((field) => [field.id, field] as const),
    ),
  );
  for (const [id, value] of Object.entries(draft.answers)) {
    const field = fields.get(id);
    if (!field) return { status: "invalid" };
    // Partial/invalid user input is retained for correction, including hidden fields.
    const shape = field.kind === "boolean" ? "boolean" : "string";
    if (
      field.kind === "multiChoice"
        ? !Array.isArray(value)
        : typeof value !== shape
    )
      return { status: "invalid" };
  }
  if (
    draft.activeStepId !== null &&
    !flow.steps.some((step) => step.id === draft.activeStepId)
  )
    return { status: "invalid" };
  const state = transition(flow, initialState(flow, draft.answers), {
    type: "open",
    target:
      draft.activeStepId === null
        ? { type: "review" }
        : { type: "step", stepId: draft.activeStepId },
  }).state;
  return { status: "ready", draft, state, migrated };
}

export function importDraft(
  flow: FlowDefinition,
  json: string,
  migrate?: DraftMigration,
): DraftRestore {
  if (json.length > 1_000_000) return { status: "invalid" };
  try {
    return restoreDraft(flow, JSON.parse(json), migrate);
  } catch {
    return { status: "invalid" };
  }
}

/** Export validates too; incomplete answers are allowed, unknown metadata is not. */
export function exportDraft(
  flow: FlowDefinition,
  draft: DraftEnvelope,
): string {
  const restored = restoreDraft(flow, draft);
  if (restored.status !== "ready") throw new Error("Invalid draft");
  const json = JSON.stringify(restored.draft);
  if (json.length > 1_000_000) throw new Error("Draft is too large");
  return json;
}
