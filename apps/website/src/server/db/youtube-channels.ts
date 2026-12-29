import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { prisma } from "@alveusgg/database";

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

async function checkHandleIsUnused({ channelId, handle }: YouTubeChannelInput) {
  const existing = await prisma.youTubeChannel.findUnique({
    where: { handle },
  });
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
