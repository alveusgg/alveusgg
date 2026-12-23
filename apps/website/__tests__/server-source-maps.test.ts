import * as fs from "node:fs/promises";
import * as Module from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, it, onTestFinished, vi } from "vitest";

import { sourceMapFramesIntegration } from "@/server/utils/sentry";

import { traceServerSourceMaps } from "../build-scripts/trace-server-source-maps";

vi.mock("@/env", () => ({ env: {} }));

it("traces a server chunk's indexed map and restores Sentry frames", async () => {
  await using root = await fs.mkdtempDisposable(join(tmpdir(), "server-maps-"));
  const distDir = join(root.path, ".next");
  const server = join(distDir, "server");
  const trace = join(server, "page.js.nft.json");
  const filename = join(server, "chunk.js");
  await fs.mkdir(server, { recursive: true });
  await fs.writeFile(
    trace,
    JSON.stringify({ version: 1, files: ["chunk.js"] }),
  );
  await fs.writeFile(filename, "0;\n1;\n//# sourceMappingURL=chunk.js.map");

  const sources = [
    "../../apps/website/src/pages/%5Bid%5D.tsx",
    "../../node_modules/%40scope/example/index.js",
  ];
  const sections = sources.map((source, line) => ({
    offset: { line, column: 0 },
    map: {
      version: 3,
      names: [],
      sources: [source],
      sourcesContent: ["original line"],
      mappings: "AAAA",
    },
  }));
  const map = { version: 3, sources: [], sections };
  await fs.writeFile(filename + ".map", JSON.stringify(map));

  await traceServerSourceMaps({ distDir });
  expect(JSON.parse(await fs.readFile(trace, "utf8"))).toMatchObject({
    files: ["chunk.js", "chunk.js.map"],
  });

  const previous = Module.getSourceMapsSupport();
  onTestFinished(() => Module.setSourceMapsSupport(previous.enabled, previous));
  Module.setSourceMapsSupport(true);
  Module.createRequire(import.meta.url)(filename);

  const frames = [1, 2].map((lineno) => ({ filename, lineno, colno: 1 }));
  sourceMapFramesIntegration.processEvent({
    exception: { values: [{ stacktrace: { frames } }] },
  });
  expect(frames).toMatchObject([
    { filename: "src/pages/[id].tsx", context_line: "original line" },
    { filename: "node_modules/@scope/example/index.js", in_app: false },
  ]);
});
