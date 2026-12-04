import {
  exportSubmissionAttempt,
  importSubmissionAttempt,
  type FlowDefinition,
  type SubmissionAttempt,
  type SubmissionState,
} from "@formpath-internal/core";

export type SubmissionRead =
  | {
      status: "read";
      revision: string | null;
      pending: Extract<SubmissionState, { status: "unknown" }> | null;
    }
  | { status: "invalid" | "unavailable" };
export type SubmissionWrite =
  | { status: "saved"; revision: string }
  | { status: "conflict"; current: SubmissionRead }
  | { status: "invalid" | "unavailable" };

/** Construct after consent; no browser access until read/stage/clear is called. */
export function createBrowserSubmissionStore(
  flow: FlowDefinition,
  namespace: string,
  storage: Pick<Storage, "getItem" | "setItem">,
  locks: LockManager | undefined,
) {
  if (!namespace.trim()) throw new Error("Submission namespace is required");
  // Separate from answer drafts; one key across versions preserves old attempts.
  const key = `formpath-submission:${namespace}:${flow.id}`;
  function read(): SubmissionRead {
    let raw: string | null;
    try {
      raw = storage.getItem(key);
    } catch {
      return { status: "unavailable" };
    }
    try {
      if (raw === null)
        return { status: "read", revision: null, pending: null };
      if (raw.length > 2_100_000) return { status: "invalid" };
      const value: unknown = JSON.parse(raw);
      if (
        typeof value !== "object" ||
        value === null ||
        Object.keys(value).length !== 2 ||
        !("revision" in value) ||
        !("attempt" in value) ||
        typeof value.revision !== "string" ||
        !/^[a-f0-9-]{36}$/.test(value.revision) ||
        (value.attempt !== null && typeof value.attempt !== "string")
      )
        return { status: "invalid" };
      if (value.attempt === null)
        return { status: "read", revision: value.revision, pending: null };
      const recovered = importSubmissionAttempt(flow, value.attempt);
      return recovered.status === "ready"
        ? { status: "read", revision: value.revision, pending: recovered.state }
        : { status: "invalid" };
    } catch {
      return { status: "invalid" };
    }
  }
  async function write(
    expectedRevision: string | null,
    attempt: SubmissionAttempt | null,
  ): Promise<SubmissionWrite> {
    if (!locks) return { status: "unavailable" };
    let serialized: string | null = null;
    if (attempt !== null) {
      try {
        serialized = exportSubmissionAttempt(flow, attempt);
      } catch {
        return { status: "invalid" };
      }
    }
    try {
      return await locks.request(key, () => {
        const current = read();
        if (current.status !== "read") return current;
        if (
          current.revision !== expectedRevision ||
          (attempt !== null && current.pending !== null)
        )
          return { status: "conflict" as const, current };
        const revision = crypto.randomUUID();
        // Clearing keeps a revision so stale tabs cannot start a fresh attempt.
        storage.setItem(key, JSON.stringify({ revision, attempt: serialized }));
        return { status: "saved" as const, revision };
      });
    } catch {
      return { status: "unavailable" };
    }
  }
  return {
    key,
    read,
    /** Await saved before transport. A pending attempt can never be replaced. */
    stage: (revision: string | null, attempt: SubmissionAttempt) =>
      write(revision, attempt),
    /** Only after definitive server resolution, using that attempt's revision. */
    clear: (revision: string) => write(revision, null),
  };
}
