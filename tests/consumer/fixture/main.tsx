import { createRoot } from "react-dom/client";
import {
  useFlow,
  useFlowHistory,
  ErrorSummary,
} from "@formpath-internal/react";
import { definition } from "./flow.js";

export function Consumer() {
  const flow = useFlow(definition);
  const recovered = useFlowHistory(definition, flow);
  return (
    <main ref={flow.root}>
      <h1 id="flow-heading" tabIndex={-1}>
        Packed consumer
      </h1>
      <p>{recovered ? "Recovered" : flow.state.location.type}</p>
      <ErrorSummary errors={flow.errors}>
        {(error) => error.translationKey}
      </ErrorSummary>
    </main>
  );
}
if (typeof document !== "undefined")
  createRoot(document.getElementById("root")!).render(<Consumer />);
