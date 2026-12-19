import { waitUntil } from "@vercel/functions";
import { z } from "zod";

import { prisma } from "@alveusgg/database";

import { createQueueTask, enqueue } from "@/server/utils/queue";
import { captureException } from "@/server/utils/sentry";

const createPushesSchema = z.object({
  notificationId: z.cuid(),
  expiresAt: z.number(),
  subscriptionIds: z.array(z.cuid()),
});

export const batchedCreateNotificationPushesTask = createQueueTask({
  schema: createPushesSchema,
  action: async (options) => {
    try {
      const notification = await prisma.notification.findUnique({
        where: { id: options.notificationId },
      });

      if (
        !notification ||
        notification.canceledAt !== null ||
        notification.expiresAt < new Date()
      ) {
        return false;
      }

      const calls: Array<Promise<boolean>> = [];
      options.subscriptionIds.forEach((subscriptionId) => {
        calls.push(
          enqueue("sendPush", {
            message: notification.message,
            notificationId: notification.id,
            subscriptionId: subscriptionId,
            expiresAt: options.expiresAt,
            urgency: notification.urgency,
            tag: notification.tag || undefined,
            title: notification.title || undefined,
            imageUrl: notification.imageUrl || undefined,
          }),
        );
      });

      waitUntil(Promise.allSettled(calls));

      return true;
    } catch (e) {
      console.error("Failed to create notification", e);
      captureException(e, {
        contexts: {
          notification: {
            notificationId: options.notificationId,
            subscriptionCount: options.subscriptionIds.length,
          },
        },
      });
      return false;
    }
  },
});
