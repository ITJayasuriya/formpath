import assert from "node:assert/strict";
import { verifyNext } from "./next.mjs";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../../", import.meta.url));
const directory = mkdtempSync(join(root, ".consumer-"));
const run = (command, args, cwd = directory) =>
  execFileSync(command, args, {
    cwd,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    timeout: 180_000,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
const json = (name, data) =>
  writeFileSync(join(directory, name), JSON.stringify(data, null, 2));
try {
  const tarballs = ["core", "react"].map((name) => {
    const [pack] = JSON.parse(
      run(
        "npm",
        [
          "pack",
          `./packages/${name}`,
          "--json",
          "--pack-destination",
          directory,
          "--ignore-scripts",
        ],
        root,
      ),
    );
    assert(pack.files.some((file) => file.path === "dist/index.d.ts"));
    assert(pack.files.some((file) => file.path === "LICENSE"));
    assert(
      pack.files.every((file) =>
        /^(dist\/(?!.*\.test\.)|package.json$|LICENSE$|README.md$)/.test(
          file.path,
        ),
      ),
      "Unexpected packed content",
    );
    return join(directory, pack.filename);
  });
  cpSync(join(root, "tests/consumer/fixture"), directory, { recursive: true });
  json("package.json", { private: true, type: "module" });
  // Install copied tarballs, never workspace symlinks or repository source.
  console.log(
    run("npm", [
      "install",
      "--ignore-scripts",
      "--package-lock=false",
      "--no-audit",
      "--no-fund",
      ...tarballs,
      "react@19.3.1",
      "react-dom@19.3.1",
      "react-hook-form@7.92.0",
      "@types/react@19.3.0",
      "@types/react-dom@19.3.0",
      "@types/node@26.6.6",
      "typescript@6.0.3",
      "vite@8.3.8",
      "next@16.4.6",
    ]),
  );
  json("tsconfig.json", {
    compilerOptions: {
      target: "ES2022",
      module: "NodeNext",
      moduleResolution: "NodeNext",
      jsx: "react-jsx",
      strict: true,
      skipLibCheck: true,
      types: ["node", "react", "react-dom"],
      outDir: "compiled",
    },
    include: ["*.ts", "*.tsx"],
  });
  run(join(directory, "node_modules/.bin/tsc"), []);
  console.log(run("node", ["compiled/verify.js"]));
  run("npm", ["ls", "--all"]);
  assert(
    readFileSync(
      join(directory, "node_modules/@formpath-internal/react/dist/index.js"),
      "utf8",
    ).startsWith('"use client"'),
  );
  writeFileSync(
    join(directory, "index.html"),
    '<div id="root"></div><script type="module" src="/main.tsx"></script>',
  );
  console.log(run(join(directory, "node_modules/.bin/vite"), ["build"]));
  cpSync(join(root, "examples/volunteer/app"), join(directory, "app"), {
    recursive: true,
  });
  cpSync(
    join(root, "examples/volunteer/next.config.mjs"),
    join(directory, "next.config.mjs"),
  );
  cpSync(
    join(root, "examples/volunteer/tsconfig.json"),
    join(directory, "tsconfig.json"),
  );
  console.log(
    run(join(directory, "node_modules/.bin/next"), ["build", "--webpack"]),
  );
  await verifyNext(directory, root);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
