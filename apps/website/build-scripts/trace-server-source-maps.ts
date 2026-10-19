import { hash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

import type { NftJson } from "next/dist/build/nft";

// Turbopack emits server source maps but omits them from the traces used to
// package each function. Include only the maps for that function's own files
// so Node can resolve its stack frames at runtime (src/server/utils/sentry.ts).
export async function traceServerSourceMaps({ distDir }: { distDir: string }) {
  const server = join(distDir, "server");
  const files = await readdir(server, { recursive: true });
  const maps = new Map<string, string>();
  for (const file of files) {
    if (!file.endsWith(".js.map")) continue;
    const path = join(server, file);
    maps.set(path, hash("sha256", await readFile(path)));
  }

  for (const file of files) {
    if (!file.endsWith(".js.nft.json")) continue;
    const path = join(server, file);
    const trace = JSON.parse(await readFile(path, "utf8")) as NftJson;
    const originalLength = trace.files.length;
    const entry = basename(file, ".nft.json");
    const directory = dirname(path);
    const sources = new Set([entry, ...trace.files]);
    for (const source of sources) {
      if (!source.endsWith(".js")) continue;
      const map = `${source}.map`;
      const digest = maps.get(join(directory, map));
      if (!digest || sources.has(map)) continue;

      // Append to keep the indices of existing hashes and symlinks intact.
      trace.files.push(map);
      trace.fileHashes?.push(digest);
    }
    if (trace.files.length !== originalLength) {
      await writeFile(path, JSON.stringify(trace));
    }
  }
}
