import { useId, useRef, useState } from "react";
import type { FlowDefinition } from "@formpath-internal/core";
import { createBrowserDraftStore } from "./draftStore.js";
import type { useFlow } from "./useFlow.js";

type Store = ReturnType<typeof createBrowserDraftStore>;
type Snapshot = ReturnType<Store["read"]>;

/** Consumer policy: explicit consent and manual snapshots, never automatic writes. */
export function DraftControls({
  flow,
  definition,
  namespace,
}: {
  flow: ReturnType<typeof useFlow>;
  definition: FlowDefinition;
  namespace: string;
}) {
  const headingId = useId();
  const [session, setSession] = useState<{
    store: Store;
    snapshot: Snapshot;
  }>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const snapshot = session?.snapshot;
  const readable = snapshot?.status === "read";
  const savedDraft =
    readable && snapshot.draft?.status === "ready"
      ? snapshot.draft.draft
      : null;
  const ready =
    readable && (!snapshot.draft || snapshot.draft.status === "ready");

  async function write(clear: boolean) {
    if (!session || !readable || !ready || writing.current) return;
    writing.current = true;
    setBusy(true);
    try {
      const result = await session.store.write(
        snapshot.revision,
        clear
          ? null
          : {
              flowId: definition.id,
              schemaVersion: definition.version,
              answers: flow.state.answers,
              activeStepId:
                flow.state.location.type === "step"
                  ? flow.state.location.stepId
                  : null,
              updatedAt: new Date().toISOString(),
            },
      );
      if (result.status === "saved") {
        setSession({ ...session, snapshot: session.store.read() });
        setMessage(
          clear
            ? "Saved copy cleared. Your current answers are still in this tab."
            : "Snapshot saved on this device. Save again after making changes.",
        );
      } else if (result.status === "conflict") {
        // Do not adopt the new revision until the user explicitly checks it.
        setMessage(
          "Another tab changed the saved copy. Nothing was overwritten. Check the saved copy before saving or clearing again.",
        );
      } else {
        setMessage("Saving is unavailable. Your answers remain in this tab.");
      }
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return (
    <aside className="draft-controls" aria-labelledby={headingId}>
      <h2 id={headingId}>Keep a draft on this device</h2>
      <p>
        Memory only until you choose to save. Use fictitious details. Saved
        answers, including hidden answers, stay in this browser and may be seen
        by others using this device. Saving is manual; storage can be cleared by
        your browser. A draft never saves a receipt.
      </p>
      {!session ? (
        <button
          className="secondary"
          onClick={() => {
            try {
              const store = createBrowserDraftStore(
                definition,
                namespace,
                window.localStorage,
                navigator.locks,
              );
              setSession({ store, snapshot: store.read() });
              setMessage(
                "Draft storage enabled for this visit. Nothing saved yet.",
              );
            } catch {
              setMessage(
                "Storage is unavailable. Your answers remain in this tab.",
              );
            }
          }}
        >
          Enable same-device drafts
        </button>
      ) : (
        <>
          <div className="draft-actions">
            <button
              className="secondary"
              disabled={busy || !ready}
              onClick={() => void write(false)}
            >
              Save current answers
            </button>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                setSession({ ...session, snapshot: session.store.read() });
                setMessage(
                  "Saved copy checked. Restore it, or explicitly save your current answers over it.",
                );
              }}
            >
              Check saved copy
            </button>
            {savedDraft && (
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  const result = flow.restore(savedDraft);
                  setMessage(
                    result.status === "ready"
                      ? "Saved answers restored. No receipt was restored."
                      : "This draft could not be restored. Your answers are unchanged.",
                  );
                }}
              >
                Replace current answers with saved draft
              </button>
            )}
            <button
              className="secondary"
              disabled={busy || !ready}
              onClick={() => void write(true)}
            >
              Clear saved copy
            </button>
          </div>
          <p>
            {readable
              ? snapshot.draft === null
                ? "No saved draft."
                : snapshot.draft.status === "ready"
                  ? "A saved draft is available. Restoring replaces your current answers."
                  : "This draft needs migration or is invalid. It has been kept untouched."
              : "Saved storage cannot be read. It has been kept untouched."}
          </p>
        </>
      )}
      <p role="status" aria-label="Draft saving">
        {busy ? "Saving…" : message}
      </p>
    </aside>
  );
}
