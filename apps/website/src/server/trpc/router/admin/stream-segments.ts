import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { env } from "@/env";

import { searchCategories } from "@/server/apis/twitch";
import {
  createStreamSegment,
  editSegmentTitleTemplate,
  editStreamSegment,
  getStreamSegment,
  getStreamSegmentChannels,
  getStreamSegments,
  segmentTitleTemplateSchema,
  streamSegmentSchema,
} from "@/server/db/stream-segments";
import {
  createCheckPermissionMiddleware,
  protectedProcedure,
  router,
} from "@/server/trpc/trpc";
import {
  createFileStorageUpload,
  imageUploadInputSchema,
} from "@/server/utils/file-storage";

import { permissions } from "@/data/permissions";

const uploadPrefix = "stream-segments/";

const permittedProcedure = protectedProcedure.use(
  createCheckPermissionMiddleware(permissions.manageStreamSegments),
);

export const adminStreamSegmentsRouter = router({
  getSegments: permittedProcedure.query(getStreamSegments),

  getSegment: permittedProcedure.input(z.cuid()).query(async ({ input }) => {
    const segment = await getStreamSegment(input);
    if (!segment) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Segment not found",
      });
    }
    return segment;
  }),

  createOrEditSegment: permittedProcedure
    .input(
      z
        .discriminatedUnion("action", [
          z.object({ action: z.literal("create") }),
          z.object({ action: z.literal("edit"), id: z.cuid() }),
        ])
        .and(streamSegmentSchema),
    )
    .mutation(async ({ input }) => {
      switch (input.action) {
        case "create": {
          const { action: _, ...data } = input;
          await createStreamSegment(data);
          break;
        }
        case "edit": {
          const { action: _, id, ...data } = input;
          await editStreamSegment(id, data);
          break;
        }
      }
    }),

  deleteSegment: permittedProcedure
    .input(z.cuid())
    .mutation(async ({ ctx, input: id }) => {
      await ctx.prisma.streamSegment.delete({ where: { id } });
    }),

  getChannels: permittedProcedure.query(getStreamSegmentChannels),

  editTitleTemplate: permittedProcedure
    .input(segmentTitleTemplateSchema)
    .mutation(({ input }) => editSegmentTitleTemplate(input)),

  searchCategories: permittedProcedure
    .input(z.string().trim().min(1).max(100))
    .query(({ input }) => searchCategories(input)),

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

      return {
        viewUrl: String(viewUrl),
        // Storage needs SSL, so in development uploads go through our server
        uploadUrl:
          env.NODE_ENV === "development"
            ? `/api/file-upload${uploadUrl.pathname}${uploadUrl.search}`
            : String(uploadUrl),
        fileStorageObjectId: fileStorageObject.id,
      };
    }),
});
