import { readdir, stat, unlink } from "node:fs/promises";
import { join } from "node:path";

/**
 * Clean up old cache files
 */
export async function pruneVideoCache(distDir: string) {
  const cache = join(distDir, "cache/video-loader");
  // Get all files in the cache dir
  const cacheFiles = await readdir(cache, { withFileTypes: true })
    .then((file) => file.filter((f) => f.isFile()).map((f) => f.name))
    .catch(() => []);

  // Remove all files last accessed over 24 hours ago
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  await Promise.all(
    cacheFiles.map(async (file) => {
      const path = join(cache, file);
      const info = await stat(path).catch(() => null);
      if (info && info.atimeMs < cutoff) await unlink(path).catch(() => {});
    }),
  );
}
