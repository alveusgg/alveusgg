import { z } from "zod";

import {
  createYouTubeChannel,
  deleteYouTubeChannel,
  editYouTubeChannel,
  getYouTubeChannels,
  revalidateYouTubeChannelPages,
  youTubeChannelSchema,
} from "@/server/db/youtube-channels";
import {
  createCheckPermissionMiddleware,
  protectedProcedure,
  router,
} from "@/server/trpc/trpc";

import { permissions } from "@/data/permissions";

const permittedProcedure = protectedProcedure.use(
  createCheckPermissionMiddleware(permissions.manageYouTubeChannels),
);

export const adminYouTubeChannelsRouter = router({
  getChannels: permittedProcedure.query(() => getYouTubeChannels()),

  createChannel: permittedProcedure
    .input(youTubeChannelSchema)
    .mutation(async ({ ctx, input }) => {
      await createYouTubeChannel(input);
      await revalidateYouTubeChannelPages(ctx.res);
    }),

  editChannel: permittedProcedure
    .input(youTubeChannelSchema)
    .mutation(async ({ ctx, input }) => {
      await editYouTubeChannel(input);
      await revalidateYouTubeChannelPages(ctx.res);
    }),

  deleteChannel: permittedProcedure
    .input(z.string())
    .mutation(async ({ ctx, input: channelId }) => {
      await deleteYouTubeChannel(channelId);
      await revalidateYouTubeChannelPages(ctx.res);
    }),
});
