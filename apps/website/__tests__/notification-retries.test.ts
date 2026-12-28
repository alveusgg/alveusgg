import { expect, test, vi } from "vitest";

import { retryPendingNotificationPushes } from "@/server/notifications";
import { enqueue } from "@/server/utils/queue";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/env", () => ({
  env: { PUSH_BATCH_SIZE: 2, PUSH_MAX_ATTEMPTS: 5, PUSH_RETRY_DELAY_MS: 1000 },
}));
vi.mock("@alveusgg/database", () => ({
  prisma: { notificationPush: { findMany } },
}));
vi.mock("@/server/outgoing-webhooks", () => ({
  triggerDiscordChannelWebhook: vi.fn(),
}));
vi.mock("@/server/utils/queue", () => ({
  enqueue: vi.fn(async () => true),
}));

type PageFilter =
  | { notificationId: { gt: string } }
  | { notificationId: string; subscriptionId: { gt: string } };

test("retries each due push once when a previous batch leaves the pending set", async () => {
  const expiresAt = new Date(Date.now() + 60_000);
  const push = (notificationId: string, subscriptionId: string) => ({
    notificationId,
    subscriptionId,
    attempts: 1,
    expiresAt,
  });
  const pushes = [
    push("a", "1"),
    push("a", "2"),
    push("a", "3"),
    push("b", "1"),
    push("b", "2"),
  ];
  const pending = [...pushes];

  findMany.mockImplementation(
    async ({
      where,
      take,
      skip = 0,
    }: {
      where: { AND?: { OR: PageFilter[] } };
      take: number;
      skip?: number;
    }) => {
      if (findMany.mock.calls.length > pushes.length)
        throw new Error("Pagination did not advance");
      const after = where.AND?.OR;
      return pending
        .filter(
          ({ notificationId, subscriptionId }) =>
            !after ||
            after.some((filter) =>
              "subscriptionId" in filter
                ? notificationId === filter.notificationId &&
                  subscriptionId > filter.subscriptionId.gt
                : notificationId > filter.notificationId.gt,
            ),
        )
        .slice(skip, skip + take);
    },
  );

  // Only the last push of the first batch has started processing.
  vi.mocked(enqueue).mockImplementationOnce(async () => {
    pending.splice(1, 1);
    return true;
  });

  await retryPendingNotificationPushes();

  const expected = pushes.map((row) => ({
    ...row,
    expiresAt: expiresAt.getTime(),
  }));
  expect(vi.mocked(enqueue).mock.calls).toEqual([
    ["batchedRetryNotificationPushes", { pushes: expected.slice(0, 2) }],
    ["batchedRetryNotificationPushes", { pushes: expected.slice(2, 4) }],
    ["batchedRetryNotificationPushes", { pushes: expected.slice(4) }],
  ]);
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      orderBy: [{ notificationId: "asc" }, { subscriptionId: "asc" }],
    }),
  );
});
