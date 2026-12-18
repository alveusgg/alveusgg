import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { env } from "@/env";

import {
  createPost,
  deletePost,
  getGiveAnHourStats,
  getMapFeatures,
  getPublicPostById,
  getPublicPosts,
  getUserPost,
  getUserPosts,
  getVolunteeringMinutes,
  showAndTellCreateInputSchema,
  showAndTellUpdateInputSchema,
  updatePost,
} from "@/server/db/show-and-tell";
import {
  protectedProcedure,
  publicProcedure,
  router,
} from "@/server/trpc/trpc";
import {
  createFileStorageUpload,
  deleteFileStorageObject,
  imageUploadInputSchema,
} from "@/server/utils/file-storage";
import { getClientIp, limit } from "@/server/utils/rate-limit";

import { notEmpty } from "@/utils/helpers";
import { extractInfoFromMapFeatures } from "@/utils/locations";

const uploadPrefix = "show-and-tell/";

const entriesPerPage = 10;

export const showAndTellRouter = router({
  getEntry: publicProcedure
    .input(z.cuid())
    .query(({ input }) => getPublicPostById(input)),

  getEntries: publicProcedure
    .input(
      z.object({
        filter: z.literal(["approved", "pendingApproval"]).optional(),
        cursor: z.cuid().nullish(),
      }),
    )
    .query(async ({ input }) => {
      const { cursor } = input;

      const items = await getPublicPosts({
        take: entriesPerPage + 1,
        cursor: cursor || undefined,
      });

      let nextCursor: typeof cursor | undefined = undefined;
      if (items.length > entriesPerPage) {
        const nextItem = items.pop();
        nextCursor = nextItem?.id || undefined;
      }

      return { items, nextCursor };
    }),

  getGiveAnHourProgress: publicProcedure
    .input(
      z
        .object({ start: z.date().optional(), end: z.date().optional() })
        .optional(),
    )
    .query(async ({ input }) => {
      const minutes = await getVolunteeringMinutes(input);
      return Math.round(minutes / 60);
    }),

  getGiveAnHourStats: publicProcedure
    .input(
      z.object({
        ranges: z
          .array(z.object({ start: z.date(), end: z.date() }))
          .min(1)
          .max(12),
      }),
    )
    .query(({ input }) => getGiveAnHourStats(input)),

  create: publicProcedure
    .input(showAndTellCreateInputSchema)
    .mutation(
      async ({ ctx, input }) =>
        await createPost(ctx.res, input, (await ctx.getSession())?.user?.id),
    ),

  update: protectedProcedure
    .input(showAndTellUpdateInputSchema)
    .mutation(async ({ ctx, input }) => {
      await updatePost(ctx.res, input, ctx.session.user.id);
      return getUserPost(ctx.session.user.id, input.id);
    }),

  getMyEntries: protectedProcedure.query(({ ctx }) =>
    getUserPosts(ctx.session.user.id),
  ),

  getMyEntry: protectedProcedure
    .input(z.cuid())
    .query(({ ctx, input }) => getUserPost(ctx.session.user.id, input)),

  delete: protectedProcedure
    .input(z.cuid())
    .mutation(async ({ ctx, input }) => {
      const post = await getUserPost(ctx.session.user.id, input);
      if (!post) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Post not found" });
      }

      await Promise.allSettled([
        deletePost(ctx.res, post.id, ctx.session.user.id),
        // Delete all file attachments
        ...post.attachments
          .map(({ imageAttachment }) => imageAttachment?.fileStorageObject?.id)
          .filter(notEmpty)
          .map((id) => deleteFileStorageObject(id)),
      ]);
    }),

  createFileUpload: publicProcedure
    .input(imageUploadInputSchema)
    .mutation(async ({ ctx, input }) => {
      // Anyone can submit a post, so limit how many upload URLs one client
      // can create (a post has at most MAX_IMAGES images)
      const clientIp = getClientIp(ctx.req);
      if (
        clientIp &&
        !(await limit(`show-and-tell-upload-${clientIp}`, 50, "10 m"))
      ) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "Too many uploads. Please wait a few minutes and try again.",
        });
      }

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

  getPostsFromANewLocation: publicProcedure.query(async () => {
    const mapFeatures = await getMapFeatures();

    return extractInfoFromMapFeatures(mapFeatures).postsFromANewLocation;
  }),
});
