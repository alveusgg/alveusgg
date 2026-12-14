import { createTRPCClient, httpLink } from "@trpc/client";
import type { inferRouterInputs } from "@trpc/server";
import { Receiver } from "@upstash/qstash";
import type { NextApiRequest } from "next";
import superjson, { serialize } from "superjson";
import type { ZodType, z } from "zod";

import { env } from "@/env";

import type { AppRouter } from "@/server/trpc/router/_app";
import { captureException } from "@/server/utils/sentry";

export const createQueueTask = <T extends ZodType>(task: {
  schema: T;
  action: (options: z.output<T>) => Promise<boolean>;
}) => ({
  schema: task.schema,
  // Parsing with the task's own schema keeps the input and action paired
  run: (input: unknown) => task.action(task.schema.parse(input)),
});

export type QueueTask<T extends ZodType = ZodType> = ReturnType<
  typeof createQueueTask<T>
>;

type QueueInputs = inferRouterInputs<AppRouter>["queueTasks"];

// Mapped explicitly so procedures can be looked up by a generic name
type QueueProcedures = {
  [N in keyof QueueInputs]: {
    mutate: (input: QueueInputs[N]) => Promise<unknown>;
  };
};

// QStash replies with its own `{ messageId }` rather than the procedure's result
const qstashFetch: typeof fetch = async (url, init) => {
  const res = await fetch(url, init);
  if (!res.ok) {
    throw new Error(`Failed to publish to QStash: ${res.status}`);
  }
  return Response.json({ result: { data: serialize(true) } });
};

const queueProcedures: QueueProcedures | undefined =
  env.UPSTASH_QSTASH_URL && env.UPSTASH_QSTASH_KEY
    ? createTRPCClient<AppRouter>({
        links: [
          httpLink({
            url: `${env.UPSTASH_QSTASH_URL}${new URL("/api/trpc", env.NEXT_PUBLIC_BASE_URL)}`,
            transformer: superjson,
            headers: { Authorization: `Bearer ${env.UPSTASH_QSTASH_KEY}` },
            fetch: qstashFetch,
          }),
        ],
      }).queueTasks
    : undefined;

export async function enqueue<N extends keyof QueueInputs>(
  name: N,
  body: QueueInputs[N],
) {
  try {
    // Use queue
    if (queueProcedures) {
      await queueProcedures[name].mutate(body);
      return true;
    }

    // Run in-process, imported lazily as the tasks themselves enqueue tasks
    const { queueTasks } = await import("@/server/trpc/router/queue-tasks");
    return await queueTasks[name].run(body);
  } catch (e) {
    console.error(`Failed to enqueue ${name}`, e);
    captureException(e, { tags: { "queue.task": name } });
    return false;
  }
}

const receiver =
  env.UPSTASH_QSTASH_CURRENT_SIGNING_KEY && env.UPSTASH_QSTASH_NEXT_SIGNING_KEY
    ? new Receiver({
        currentSigningKey: env.UPSTASH_QSTASH_CURRENT_SIGNING_KEY,
        nextSigningKey: env.UPSTASH_QSTASH_NEXT_SIGNING_KEY,
        devMode: false,
      })
    : undefined;

export async function verifyQStashSignature(req: NextApiRequest) {
  const signature = req.headers["upstash-signature"];
  if (
    !receiver ||
    typeof signature !== "string" ||
    typeof req.body !== "string" ||
    !req.url
  ) {
    return false;
  }

  return receiver
    .verify({
      signature,
      body: req.body,
      url: new URL(req.url, env.NEXT_PUBLIC_BASE_URL).toString(),
    })
    .catch(() => false);
}
