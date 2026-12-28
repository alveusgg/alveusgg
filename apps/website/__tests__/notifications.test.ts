import { beforeEach, expect, test, vi } from "vitest";

import type { Notification } from "@alveusgg/database";

import { sendNotification } from "@/server/notifications";
import { enqueue } from "@/server/utils/queue";

const { subscriptions, findMany } = vi.hoisted(() => {
  const subscriptions: { id: string; deletedAt: Date | null }[] = [];

  return {
    subscriptions,
    // Applies the same filtering and paging as the database would
    findMany: vi.fn(
      async ({
        where,
        take,
        skip = 0,
      }: {
        where: { id?: { gt?: string } };
        take: number;
        skip?: number;
      }) =>
        subscriptions
          .filter(({ deletedAt }) => deletedAt === null)
          .filter(({ id }) => !where.id?.gt || id > where.id.gt)
          .slice(skip, skip + take)
          .map(({ id }) => ({ id })),
    ),
  };
});

vi.mock("@/env", () => ({
  env: { PUSH_BATCH_SIZE: 2, PUSH_BATCH_DELAY_MS: 1, PUSH_MAX_ATTEMPTS: 5 },
}));
vi.mock("@alveusgg/database", () => ({
  prisma: { pushSubscription: { findMany } },
}));
vi.mock("@/server/outgoing-webhooks", () => ({
  triggerDiscordChannelWebhook: vi.fn(),
}));
vi.mock("@/server/utils/queue", () => ({
  enqueue: vi.fn(() => Promise.resolve(true)),
}));

const notification = {
  id: "notification",
  tag: "stream",
  expiresAt: new Date("2030-01-01T00:00:00Z"),
  isPush: true,
  isDiscord: false,
} as Notification;

const enqueuedBatches = () =>
  vi
    .mocked(enqueue)
    .mock.calls.map(
      ([, body]) => (body as { subscriptionIds: string[] }).subscriptionIds,
    );

beforeEach(() => {
  vi.mocked(enqueue).mockClear();
  subscriptions.splice(
    0,
    Infinity,
    ...["a", "b", "c", "d", "e"].map((id) => ({ id, deletedAt: null })),
  );
});

test("sends pushes to every subscription in batches", async () => {
  await sendNotification(notification);

  expect(enqueuedBatches()).toEqual([["a", "b"], ["c", "d"], ["e"]]);
});

test("does not skip subscriptions when earlier ones expire while sending", async () => {
  // The first batch is processed before the second one is fetched
  vi.mocked(enqueue).mockImplementationOnce(async () => {
    for (const subscription of subscriptions.slice(0, 2)) {
      subscription.deletedAt = new Date();
    }
    return true;
  });

  await sendNotification(notification);

  expect(enqueuedBatches()).toEqual([["a", "b"], ["c", "d"], ["e"]]);
});
