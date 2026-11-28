import assert from "node:assert/strict";
import { renderToString } from "react-dom/server";
import { prepareSubmission } from "@formpath-internal/core";
import { Consumer } from "./main.js";
import { answers, definition } from "./flow.js";

assert.equal(typeof window, "undefined");
assert.deepEqual(prepareSubmission(definition, answers), {
  status: "valid",
  payload: { role: "welcome" },
});
const html = renderToString(<Consumer />);
assert.match(html, /Packed consumer/);
assert.equal(renderToString(<Consumer />), html);
// @ts-expect-error private subpath must be absent from declarations
await assert.rejects(import("@formpath-internal/core/src/definition.js"), {
  code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
});
console.log(
  "Packed ESM, hidden payload and deterministic React server render passed",
);

for (const name of [
  "@formpath-internal/core",
  "@formpath-internal/react",
  "zod",
  "react",
  "react-dom",
  "typescript",
  "vite",
]) {
  assert(
    import.meta
      .resolve(name)
      .startsWith(new URL("../node_modules/", import.meta.url).href),
    `${name} escaped consumer isolation`,
  );
}
