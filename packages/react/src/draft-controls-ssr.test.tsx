import { expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { loan } from "../../core/fixtures/flows";
import { DraftControls } from "./DraftControls.js";
import { useFlow } from "./useFlow.js";

function DraftPair() {
  const flow = useFlow(loan);
  return (
    <>
      <DraftControls flow={flow} definition={loan} namespace="first" />
      <DraftControls flow={flow} definition={loan} namespace="second" />
    </>
  );
}

it("renders deterministic consent-only SSR without browser globals and gives each heading a distinct ID", () => {
  expect(typeof window).toBe("undefined");
  const html = renderToString(<DraftPair />);
  expect(renderToString(<DraftPair />)).toBe(html);
  expect(html.match(/Enable same-device drafts/g)).toHaveLength(2);
  expect(html).not.toContain("Save current answers");
  const ids = [...html.matchAll(/<h2 id="([^"]+)"/g)].map((match) => match[1]);
  expect(new Set(ids).size).toBe(2);
  for (const id of ids) expect(html).toContain(`aria-labelledby="${id}"`);
});
