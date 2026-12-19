import { createNextApiHandler } from "@trpc/server/adapters/next";
import type { NextApiRequest, NextApiResponse } from "next";
import { getRawBody } from "raw-body";

import { env } from "@/env";

import { createContext } from "@/server/trpc/context";
import { appRouter } from "@/server/trpc/router/_app";
import { captureException } from "@/server/utils/sentry";

// Next.js API route config, the raw body is needed to verify QStash signatures
export const config = {
  api: { bodyParser: false },
  maxDuration: 60, // 60 Seconds is the maximum duration allowed in Hobby Plan
};

const trpcHandler = createNextApiHandler({
  router: appRouter,
  createContext,
  // Next's body parser is disabled, so keep its 1MB limit for unsigned requests
  maxBodySize: 1024 * 1024,
  onError: ({ path, type, error }) => {
    if (env.NODE_ENV === "development") {
      console.error(`❌ tRPC failed on ${path}: ${error}`);
    }

    // Only report unexpected errors, not client errors like UNAUTHORIZED or NOT_FOUND
    if (error.code === "INTERNAL_SERVER_ERROR") {
      captureException(error, {
        tags: { "trpc.path": path },
        // `type` is reserved by Sentry within contexts
        contexts: { trpc: { path, procedureType: type } },
      });
    }
  },
});

// export API handler
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  // Keep the raw body of QStash requests, so tRPC can verify its signature
  if (req.headers["upstash-signature"] !== undefined) {
    req.body = await getRawBody(req, { encoding: true, limit: "1mb" });
  }

  return trpcHandler(req, res);
}
