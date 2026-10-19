import { glob, unlink } from "node:fs/promises";

// A local build can otherwise publish old versions and uncompressed dev videos.
for await (const path of glob("public/videos/*.{mp4,webm,png}")) {
  if (/\.[a-f0-9]{10}\.\w+$/.test(path)) await unlink(path);
}
