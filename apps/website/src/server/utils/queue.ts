import { createTRPCClient, httpLink } from "@trpc/client";
import type { inferRouterInputs } from "@trpc/server";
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

const apiUrl = new URL("/api/trpc", env.NEXT_PUBLIC_BASE_URL).toString();

// QStash replies with its own `{ messageId }` rather than the procedure's result
const qstashFetch: typeof fetch = async (url, init) => {
  const res = await fetch(url, init);
  if (!res.ok) {
    throw new Error(`Failed to publish to QStash: ${res.status}`);
  }
  return Response.json({ result: { data: serialize(true) } });
};

const queueProcedures: QueueProcedures = createTRPCClient<AppRouter>({
  links: [
    env.UPSTASH_QSTASH_URL && env.UPSTASH_QSTASH_KEY
      ? // Use queue
        httpLink({
          url: `${env.UPSTASH_QSTASH_URL}${apiUrl}`,
          transformer: superjson,
          headers: {
            Authorization: `Bearer ${env.UPSTASH_QSTASH_KEY}`,
            "Upstash-Forward-Authorization": `Bearer ${env.ACTION_API_SECRET}`,
          },
          fetch: qstashFetch,
        })
      : // Call directly
        httpLink({
          url: apiUrl,
          transformer: superjson,
          headers: { Authorization: `Bearer ${env.ACTION_API_SECRET}` },
        }),
  ],
}).queueTasks;

export async function enqueue<N extends keyof QueueInputs>(
  name: N,
  body: QueueInputs[N],
) {
  try {
    await queueProcedures[name].mutate(body);
    return true;
  } catch (e) {
    console.error(`Failed to enqueue ${name}`, e);
    captureException(e, { tags: { "queue.task": name } });
    return false;
  }
}
