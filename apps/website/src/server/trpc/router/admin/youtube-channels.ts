import { z } from "zod";

import {
  createYouTubeChannel,
  deleteYouTubeChannel,
  editYouTubeChannel,
  getYouTubeChannels,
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
    .mutation(async ({ input }) => {
      await createYouTubeChannel(input);
    }),

  editChannel: permittedProcedure
    .input(youTubeChannelSchema)
    .mutation(async ({ input }) => {
      await editYouTubeChannel(input);
    }),

  deleteChannel: permittedProcedure
    .input(z.string())
    .mutation(async ({ input: channelId }) => {
      await deleteYouTubeChannel(channelId);
    }),
});
