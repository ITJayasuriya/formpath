import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  createBrowserDraftStore,
  useFlow,
  useFlowHistory,
} from "@formpath-internal/react";
import { loan, loanAnswers } from "../../packages/core/fixtures/flows";

// Explicit user actions only: this fixture never reads storage during hydration.
function Fixture() {
  const flow = useFlow(loan);
  const [saved, setSaved] = useState(false);
  useFlowHistory(loan, flow);
  return (
    <main ref={flow.root}>
      <h1 id="flow-heading" tabIndex={-1}>
        {flow.state.location.type === "step"
          ? flow.state.location.stepId
          : "Review"}
      </h1>
      <label>
        Equipment
        <input
          value={String(flow.state.answers.equipment ?? "")}
          onChange={(event) =>
            flow.dispatch({
              type: "answer",
              fieldId: "equipment",
              value: event.target.value,
            })
          }
        />
      </label>
      <button
        onClick={async () => {
          const store = createBrowserDraftStore(
            loan,
            "restore-fixture",
            localStorage,
            navigator.locks,
          );
          const current = store.read();
          if (current.status !== "read")
            throw new Error("Unreadable fixture store");
          const saved = await store.write(current.revision, {
            flowId: loan.id,
            schemaVersion: loan.version,
            answers: loanAnswers,
            activeStepId: null,
            updatedAt: "2026-12-02T00:00:00Z",
          });
          if (saved.status !== "saved") throw new Error("Failed fixture save");
          setSaved(true);
        }}
      >
        Save synthetic fixture
      </button>
      <p role="status">{saved ? "Saved fixture" : ""}</p>
      <button
        onClick={() => {
          const store = createBrowserDraftStore(
            loan,
            "restore-fixture",
            localStorage,
            navigator.locks,
          );
          const current = store.read();
          if (current.status !== "read" || current.draft?.status !== "ready")
            throw new Error("Missing fixture draft");
          flow.restore(current.draft.draft);
        }}
      >
        Restore saved answers
      </button>
      <button
        onClick={() =>
          flow.dispatch({ type: "open", target: { type: "review" } })
        }
      >
        Continue
      </button>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Fixture />
  </StrictMode>,
);
