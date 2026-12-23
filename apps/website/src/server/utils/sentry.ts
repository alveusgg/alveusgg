import { type SourceMapPayload, findSourceMap } from "node:module";

import * as Sentry from "@sentry/nextjs";
import { waitUntil } from "@vercel/functions";

import { env } from "@/env";

/**
 * Next.js replaces `Error.prepareStackTrace`, so `--enable-source-maps` (in our Vercel
 * `NODE_OPTIONS`) only maps errors that get logged, not the `error.stack` that Sentry parses.
 * Map the frames with the server source maps that Node.js has already loaded instead,
 * so they don't need to be uploaded to Sentry.
 */
export const sourceMapFramesIntegration = {
  name: "SourceMapFrames",
  processEvent(event: Sentry.Event) {
    for (const exception of event.exception?.values ?? []) {
      exception.stacktrace?.frames?.forEach(sourceMapFrame);
    }
    return event;
  },
};

// Turbopack uses relative URLs such as ../../../../../apps/website/src/pages/%5Bid%5D.tsx.
function toSourcePath(source: string) {
  const path = source
    .replace(/^(\.\.\/)+/, "")
    .replace(/^file:.*\/apps\//, "apps/")
    .replace(/^.*\/node_modules\//, "node_modules/");
  if (!path.startsWith("apps/") && !path.startsWith("node_modules/")) return;
  try {
    return decodeURIComponent(path.replace(/^apps\/website\//, ""));
  } catch {
    // Keep the original frame if a source URL is malformed.
    return;
  }
}

function sourceMapFrame(frame: Sentry.StackFrame) {
  // Only map our own build output, as packages like Next.js ship their own source maps
  if (!frame.filename || !/\/\.next\/(?:dev\/)?server\//.test(frame.filename))
    return;
  if (!frame.lineno || !frame.colno) return;

  const sourceMap = findSourceMap(frame.filename);
  const origin = sourceMap?.findOrigin(frame.lineno, frame.colno);
  if (!sourceMap || !origin || !("fileName" in origin)) return;

  const path = toSourcePath(origin.fileName);
  if (!path) return;
  frame.filename = frame.abs_path = path;
  frame.lineno = origin.lineNumber;
  frame.colno = origin.columnNumber;
  frame.in_app = !path.startsWith("node_modules/");
  delete frame.module;

  if (!frame.in_app) return;
  // Turbopack emits indexed maps. Node resolves the location across sections,
  // but the source text stays in the section that owns the file.
  const payload: SourceMapPayload & { sections?: { map: SourceMapPayload }[] } =
    sourceMap.payload;
  const { sources, sourcesContent } =
    payload.sections?.find(({ map }) => map.sources?.includes(origin.fileName))
      ?.map ?? payload;
  const index = sources?.indexOf(origin.fileName);
  const lines = sourcesContent?.[index]?.split("\n");
  if (lines) {
    const line = origin.lineNumber - 1;
    frame.pre_context = lines.slice(Math.max(0, line - 5), line);
    frame.context_line = lines[line];
    frame.post_context = lines.slice(line + 1, line + 6);
  }
}

export function getSentryConfig(): Sentry.NodeOptions {
  if (!env.SENTRY_DSN) {
    return { enabled: false };
  }

  return {
    dsn: env.SENTRY_DSN,
    integrations: [sourceMapFramesIntegration],
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ["user-agent", "referer"] } },
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend(event) {
      // Prisma error messages start with a newline, which leaves issue titles empty
      for (const exception of event.exception?.values ?? []) {
        exception.value = exception.value?.trim();
      }
      return event;
    },
  };
}

/**
 * Report an error that we handle ourselves (so Next.js' `onRequestError` never sees it),
 * and keep the function alive until it has been sent, like `onRequestError` does.
 */
export function captureException(
  ...args: Parameters<typeof Sentry.captureException>
) {
  Sentry.captureException(...args);
  waitUntil(Sentry.flush(2_000));
}
