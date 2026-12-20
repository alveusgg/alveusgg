import { TRPCError } from "@trpc/server";
import { waitUntil } from "@vercel/functions";
import { z } from "zod";

import { prisma } from "@alveusgg/database";

import { env } from "@/env";

import {
  cancelNotification,
  getNotificationById,
  getRecentNotifications,
} from "@/server/db/notifications";
import {
  copyNotification,
  createNotification,
  rejectDuplicateNotification,
  sendNotification,
} from "@/server/notifications";
import {
  createCheckPermissionMiddleware,
  protectedProcedure,
  router,
} from "@/server/trpc/trpc";
import {
  checkAndFixUploadedImageFileStorageObject,
  createFileStorageUpload,
  imageUploadInputSchema,
} from "@/server/utils/file-storage";

import {
  notificationTextMaxLength,
  notificationTitleMaxLength,
  notificationUrlMaxLength,
} from "@/data/notifications";
import { permissions } from "@/data/permissions";

import { inputValueDatetimeLocalToUtc } from "@/utils/datetime-local";

const uploadPrefix = "notifications/";

const permittedProcedure = protectedProcedure.use(
  createCheckPermissionMiddleware(permissions.manageNotifications),
);

const localDatetimeAsDateSchema = z
  .string()
  .regex(/\d\d\d\d-\d\d-\d\dT\d\d:\d\d/)
  .transform((str) => (str ? inputValueDatetimeLocalToUtc(str) : null));

export const adminNotificationsRouter = router({
  createNotification: permittedProcedure
    .input(
      z.object({
        tag: z.string().min(2).max(100),
        text: z.string().max(notificationTextMaxLength).optional(),
        title: z.string().max(notificationTitleMaxLength),
        linkUrl: z
          .union([
            z.literal(""),
            z.string().trim().url().max(notificationUrlMaxLength),
          ])
          .optional(),
        imageUrl: z.url().max(notificationUrlMaxLength).optional(),
        vodUrl: z.url().max(notificationUrlMaxLength).optional(),
        scheduledStartAt: localDatetimeAsDateSchema.optional(),
        scheduledEndAt: localDatetimeAsDateSchema.optional(),
        fileStorageObjectId: z.cuid().optional(),
        isPush: z.boolean().optional(),
        isDiscord: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      // Check if the file storage object is valid
      if (input.fileStorageObjectId) {
        const { error } = await checkAndFixUploadedImageFileStorageObject(
          input.fileStorageObjectId,
        );
        if (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Error checking file storage object: ${error}`,
          });
        }
      }

      await rejectDuplicateNotification(input);
      const notification = await createNotification(input);
      waitUntil(sendNotification(notification));
    }),

  getNotification: permittedProcedure
    .input(z.cuid())
    .query(async ({ input }) => {
      const notification = await getNotificationById(input);
      if (!notification) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Notification not found",
        });
      }
      return notification;
    }),

  editNotification: permittedProcedure
    .input(
      z.object({
        id: z.cuid(),
        tag: z.string().min(2).max(100).nullable(),
        title: z.string().max(notificationTitleMaxLength).nullable(),
        text: z.string().max(notificationTextMaxLength),
        linkUrl: z
          .union([
            z.literal(""),
            z.string().trim().url().max(notificationUrlMaxLength),
          ])
          .nullable(),
        imageUrl: z.url().max(notificationUrlMaxLength).nullable(),
        vodUrl: z.url().max(notificationUrlMaxLength).nullable(),
        fileStorageObjectId: z.cuid().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!(await getNotificationById(input.id))) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Notification not found",
        });
      }

      if (input.fileStorageObjectId) {
        const { error } = await checkAndFixUploadedImageFileStorageObject(
          input.fileStorageObjectId,
        );
        if (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Error checking file storage object: ${error}`,
          });
        }
      }

      await prisma.notification.update({
        where: { id: input.id, canceledAt: null },
        data: {
          tag: input.tag,
          title: input.title,
          message: input.text,
          linkUrl: input.linkUrl || null,
          imageUrl: input.imageUrl,
          vodUrl: input.vodUrl,
        },
      });
      await ctx.res.revalidate(`/notifications/${input.id}`);
    }),

  getStats: permittedProcedure.query(async () => {
    const [totalNotifications, totalPushes, totalSubscriptions, pendingPushes] =
      await Promise.all([
        prisma.notification.count(),
        prisma.notificationPush.count(),
        prisma.pushSubscription.count({
          where: { deletedAt: null },
        }),
        prisma.notificationPush.count({
          where: { processingStatus: "PENDING" },
        }),
      ]);

    return {
      totalNotifications,
      totalPushes,
      totalSubscriptions,
      pendingPushes,
    };
  }),

  getRecentNotifications: permittedProcedure
    .input(
      z.object({
        limit: z.number().int().min(1).optional(),
        cursor: z.cuid().optional(),
      }),
    )
    .query(async ({ input: { limit, cursor } }) =>
      getRecentNotifications({ limit, cursor }),
    ),

  cancelNotification: permittedProcedure
    .input(z.cuid())
    .mutation(async ({ ctx, input }) => {
      await cancelNotification(input);
      await ctx.res.revalidate(`/notifications/${input}`);
    }),

  resendNotification: permittedProcedure
    .input(z.cuid())
    .mutation(async ({ input }) => {
      const notification = await copyNotification(input);
      if (notification) {
        waitUntil(sendNotification(notification));
        return true;
      }

      return false;
    }),

  createFileUpload: permittedProcedure
    .input(imageUploadInputSchema)
    .mutation(async ({ input }) => {
      const { uploadUrl, viewUrl, fileStorageObject } =
        await createFileStorageUpload({
          fileName: input.fileName,
          fileType: input.fileType,
          fileSize: input.fileSize,
          prefix: uploadPrefix,
        });

      if (env.NODE_ENV === "development") {
        /*
         * To enable uploads to DO Spaces in development, we need to proxy the request
         * through the Next.js server. This is because the DO Spaces endpoint is not
         * accessible without ssl, and Next.js does not support ssl in development.
         */

        return {
          viewUrl: String(viewUrl),
          uploadUrl: `/api/file-upload${uploadUrl.pathname}${uploadUrl.search}`,
          fileStorageObjectId: fileStorageObject.id,
        };
      }

      return {
        viewUrl: String(viewUrl),
        uploadUrl: String(uploadUrl),
        fileStorageObjectId: fileStorageObject.id,
      };
    }),
});
