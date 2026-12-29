import { TRPCError } from "@trpc/server";
import type { NextApiResponse } from "next";
import { z } from "zod";

import { prisma } from "@alveusgg/database";

import { captureException } from "@/server/utils/sentry";

const channelIdSchema = z
  .string()
  .trim()
  .regex(/^UC[\w-]{22}$/, "Must start with UC and be 24 characters long");

export const youTubeChannelSchema = z.object({
  channelId: channelIdSchema,
  // Stored without the leading @
  handle: z
    .string()
    .trim()
    .regex(/^@?[^\s@/]{3,30}$/, "Must be a valid handle, like @Alveus")
    .transform((handle) => handle.replace(/^@/, "")),
  name: z.string().trim().min(1, "Must not be empty").max(100),
});

export type YouTubeChannelInput = z.infer<typeof youTubeChannelSchema>;

export async function getYouTubeChannels() {
  return prisma.youTubeChannel.findMany({ orderBy: { name: "asc" } });
}

export async function getYouTubeChannel(channelId: string) {
  return prisma.youTubeChannel.findUnique({ where: { channelId } });
}

// The database ignores case here, so @alveus also finds @Alveus
export async function getYouTubeChannelByHandle(handle: string) {
  return prisma.youTubeChannel.findUnique({ where: { handle } });
}

/**
 * Regenerates the static pages that use the channels. The change is already
 * saved, so a failure is only reported, and the pages catch up with their next
 * regeneration.
 */
export async function revalidateYouTubeChannelPages(res: NextApiResponse) {
  await Promise.all(
    ["/", "/about/tech/presets"].map(async (path) => {
      try {
        await res.revalidate(path);
      } catch (err) {
        console.error(`Failed to revalidate ${path}`, err);
        captureException(err);
      }
    }),
  );
}

async function checkHandleIsUnused({ channelId, handle }: YouTubeChannelInput) {
  const existing = await getYouTubeChannelByHandle(handle);
  if (existing && existing.channelId !== channelId)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `The handle is already used by ${existing.name}`,
    });
}

export async function createYouTubeChannel(data: YouTubeChannelInput) {
  if (await getYouTubeChannel(data.channelId))
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This channel is already configured",
    });
  await checkHandleIsUnused(data);

  return prisma.youTubeChannel.create({ data });
}

export async function editYouTubeChannel(input: YouTubeChannelInput) {
  await checkHandleIsUnused(input);

  const { channelId, ...data } = input;
  return prisma.youTubeChannel.update({ where: { channelId }, data });
}

export async function deleteYouTubeChannel(channelId: string) {
  return prisma.youTubeChannel.delete({ where: { channelId } });
}
