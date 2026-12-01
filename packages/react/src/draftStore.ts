import {
  exportDraft,
  importDraft,
  type DraftEnvelope,
  type DraftMigration,
  type DraftRestore,
  type FlowDefinition,
} from "@formpath-internal/core";

export type DraftRead =
  | { status: "read"; revision: string | null; draft: DraftRestore | null }
  | { status: "invalid" | "unavailable" };
export type DraftWrite =
  | { status: "saved"; revision: string }
  | { status: "conflict"; current: DraftRead }
  | { status: "invalid" | "unavailable" };

/** Call only after consent, passing browser capabilities after hydration. */
export function createBrowserDraftStore(
  flow: FlowDefinition,
  namespace: string,
  storage: Pick<Storage, "getItem" | "setItem">,
  locks: LockManager | undefined,
  migrate?: DraftMigration,
) {
  if (!namespace.trim()) throw new Error("Draft namespace is required");
  // Keep one key across schema versions so upgrades cannot silently lose drafts.
  const key = `formpath:${namespace}:${flow.id}`;
  function read(): DraftRead {
    try {
      const raw = storage.getItem(key);
      if (raw === null) return { status: "read", revision: null, draft: null };
      if (raw.length > 2_100_000) return { status: "invalid" };
      const value: unknown = JSON.parse(raw);
      if (
        typeof value !== "object" ||
        value === null ||
        Object.keys(value).length !== 2 ||
        !("revision" in value) ||
        !("draft" in value) ||
        typeof value.revision !== "string" ||
        !/^[a-f0-9-]{36}$/.test(value.revision) ||
        (value.draft !== null && typeof value.draft !== "string")
      )
        return { status: "invalid" };
      return {
        status: "read",
        revision: value.revision,
        draft:
          value.draft === null ? null : importDraft(flow, value.draft, migrate),
      };
    } catch {
      return { status: "unavailable" };
    }
  }
  async function write(
    expectedRevision: string | null,
    draft: DraftEnvelope | null,
  ): Promise<DraftWrite> {
    // Refuse unsafe read-then-write when cross-tab exclusion is unavailable.
    if (!locks) return { status: "unavailable" };
    let validated: string | null = null;
    if (draft !== null) {
      try {
        validated = exportDraft(flow, draft);
      } catch {
        return { status: "invalid" };
      }
    }
    try {
      return await locks.request(key, () => {
        const current = read();
        if (current.status !== "read") return current;
        if (current.revision !== expectedRevision)
          return { status: "conflict" as const, current };
        const revision = crypto.randomUUID();
        // A clear is a tombstone: stale tabs cannot recreate a deleted draft.
        storage.setItem(key, JSON.stringify({ revision, draft: validated }));
        return { status: "saved" as const, revision };
      });
    } catch {
      return { status: "unavailable" };
    }
  }
  return { key, read, write };
}
