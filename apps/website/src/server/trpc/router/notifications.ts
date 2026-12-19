import { waitUntil } from "@vercel/functions";
import { z } from "zod";

import { getRecentNotificationsForTags } from "@/server/db/notifications";
import {
  createNotification,
  rejectDuplicateNotification,
  sendNotification,
} from "@/server/notifications";
import {
  publicProcedure,
  router,
  sharedKeyProcedure,
} from "@/server/trpc/trpc";

import {
  notificationTextMaxLength,
  notificationTitleMaxLength,
  notificationUrlMaxLength,
} from "@/data/notifications";

export const notificationsRouter = router({
  getRecentNotificationsForTags: publicProcedure
    .input(
      z.object({
        tags: z.array(z.string()),
        cursor: z.cuid().nullish(),
        search: z.string().max(100).default(""),
      }),
    )
    .query(async ({ input }) =>
      getRecentNotificationsForTags({
        tags: input.tags,
        take: 10,
        cursor: input.cursor || undefined,
        search: input.search,
      }),
    ),

  createNotification: sharedKeyProcedure
    .input(
      z.object({
        tag: z.string(),
        text: z.string().max(notificationTextMaxLength).optional(),
        title: z.string().max(notificationTitleMaxLength).optional(),
        linkUrl: z.url().max(notificationUrlMaxLength).optional(),
        imageUrl: z.url().max(notificationUrlMaxLength).optional(),
        vodUrl: z.url().max(notificationUrlMaxLength).optional(),
        scheduledStartAt: z.date().optional(),
        scheduledEndAt: z.date().optional(),
        isPush: z.boolean().optional(),
        isDiscord: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      await rejectDuplicateNotification(input);
      const notification = await createNotification(input);
      waitUntil(sendNotification(notification));
    }),
});
