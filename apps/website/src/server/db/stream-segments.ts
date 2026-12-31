import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { type Prisma, prisma } from "@alveusgg/database";

import {
  getCurrentVodTimestampUrl,
  updateChannelInformation,
} from "@/server/apis/twitch";
import { checkAndFixUploadedImageFileStorageObject } from "@/server/utils/file-storage";
import { captureException } from "@/server/utils/sentry";

import {
  getSegmentNotificationText,
  getSegmentStreamTitle,
  normalizeSegmentCommand,
  segmentCommandRegex,
  segmentDescriptionMaxLength,
  segmentImageUrlMaxLength,
  segmentTitleMaxLength,
  segmentTitlePrefixMaxLength,
  segmentTitleSuffixMaxLength,
} from "@/data/stream-segments";
import botCommands, { type Command } from "@/data/tech/commands";
import { type Scope } from "@/data/twitch";

const updateChannelScope: Scope = "channel:manage:broadcast";

// Commands that our bots already handle. The version commands aren't documented
const reservedCommands = new Set([
  "ggv",
  "ggversion",
  "notification",
  ...Object.entries<Command>(botCommands).flatMap(([name, { aliases }]) => [
    name,
    ...(aliases ?? []),
  ]),
]);

const commandSchema = z
  .string()
  .transform(normalizeSegmentCommand)
  .pipe(
    z
      .string()
      .regex(
        segmentCommandRegex,
        "Commands need 2 to 50 letters, numbers or underscores",
      )
      .refine((command) => !reservedCommands.has(command), {
        error: ({ input }) => `!${input} is already used by another command`,
      }),
  );

export const streamSegmentSchema = z.object({
  command: commandSchema,
  aliases: z.array(commandSchema).max(20),
  title: z.string().trim().min(1).max(segmentTitleMaxLength),
  description: z.string().trim().max(segmentDescriptionMaxLength),
  imageUrl: z.url().max(segmentImageUrlMaxLength).nullable(),
  fileStorageObjectId: z.cuid().optional(),
  categoryId: z.string().regex(/^\d+$/, "Pick a category from the list"),
  categoryName: z.string().min(1),
  sendNotification: z.boolean(),
  channelIds: z.array(z.string()).min(1, "Pick at least one channel"),
});

export type StreamSegmentSchema = z.infer<typeof streamSegmentSchema>;

const segmentInclude = {
  commands: { orderBy: [{ isAlias: "asc" }, { name: "asc" }] },
  channels: {
    select: { channel: { select: { channelId: true, label: true } } },
    orderBy: { channel: { label: "asc" } },
  },
} satisfies Prisma.StreamSegmentInclude;

export const getStreamSegments = () =>
  prisma.streamSegment.findMany({
    include: segmentInclude,
    orderBy: { title: "asc" },
  });

export const getStreamSegment = (id: string) =>
  prisma.streamSegment.findUnique({ where: { id }, include: segmentInclude });

async function prepareSegmentData(input: StreamSegmentSchema, id?: string) {
  const {
    command,
    aliases,
    channelIds,
    fileStorageObjectId,
    ...segment // The columns of the segment itself
  } = input;

  const names = [...new Set([command, ...aliases])];
  const conflicts = await prisma.streamSegmentCommand.findMany({
    where: { name: { in: names }, segmentId: id ? { not: id } : undefined },
    include: { segment: { select: { title: true } } },
  });
  if (conflicts.length) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: conflicts
        .map(({ name, segment }) => `!${name} already starts ${segment.title}`)
        .join(", "),
    });
  }

  if (fileStorageObjectId) {
    const { error } =
      await checkAndFixUploadedImageFileStorageObject(fileStorageObjectId);
    if (error) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Error checking file storage object: ${error}`,
      });
    }
  }

  return {
    segment,
    commands: names.map((name) => ({ name, isAlias: name !== command })),
    channels: [...new Set(channelIds)].map((channelId) => ({ channelId })),
  };
}

export async function createStreamSegment(input: StreamSegmentSchema) {
  const { segment, commands, channels } = await prepareSegmentData(input);
  await prisma.streamSegment.create({
    data: {
      ...segment,
      commands: { create: commands },
      channels: { create: channels },
    },
  });
}

export async function editStreamSegment(
  id: string,
  input: StreamSegmentSchema,
) {
  const { segment, commands, channels } = await prepareSegmentData(input, id);
  await prisma.streamSegment.update({
    where: { id },
    data: {
      ...segment,
      commands: { deleteMany: {}, create: commands },
      channels: { deleteMany: {}, create: channels },
    },
  });
}

/** Twitch only lets us update a channel with its broadcaster's own token. */
export async function getStreamSegmentChannels() {
  const channels = await prisma.twitchChannel.findMany({
    select: {
      channelId: true,
      username: true,
      label: true,
      segmentTitlePrefix: true,
      segmentTitleSuffix: true,
      broadcasterAccount: { select: { providerAccountId: true, scope: true } },
    },
    orderBy: { label: "asc" },
  });

  return channels.map(({ broadcasterAccount, ...channel }) => ({
    ...channel,
    canUpdate:
      broadcasterAccount?.providerAccountId === channel.channelId &&
      !!broadcasterAccount.scope?.split(" ").includes(updateChannelScope),
  }));
}

export const segmentTitleTemplateSchema = z.object({
  channelId: z.string(),
  prefix: z.string().trim().max(segmentTitlePrefixMaxLength),
  suffix: z.string().trim().max(segmentTitleSuffixMaxLength),
});

export async function editSegmentTitleTemplate({
  channelId,
  prefix,
  suffix,
}: z.infer<typeof segmentTitleTemplateSchema>) {
  await prisma.twitchChannel.update({
    where: { channelId },
    data: {
      segmentTitlePrefix: prefix || null,
      segmentTitleSuffix: suffix || null,
    },
  });
}

/**
 * Sets the title and category of the channel the command was used in. The
 * notification is only returned, as the chatbot queues it so that mods can
 * still cancel or replace it.
 */
export async function startStreamSegment(command: string, channelId: string) {
  const match = await prisma.streamSegmentChannel.findFirst({
    where: {
      channelId,
      segment: {
        commands: { some: { name: normalizeSegmentCommand(command) } },
      },
    },
    include: {
      segment: true,
      channel: {
        select: {
          segmentTitlePrefix: true,
          segmentTitleSuffix: true,
          broadcasterAccount: { select: { access_token: true } },
        },
      },
    },
  });
  if (!match) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "No segment with this command in this channel",
    });
  }
  const { segment, channel } = match;

  const updateChannel = async () => {
    const token = channel.broadcasterAccount?.access_token;
    if (!token) throw new Error("No broadcaster account with a token");

    await updateChannelInformation(token, channelId, {
      title: getSegmentStreamTitle({
        title: segment.title,
        prefix: channel.segmentTitlePrefix,
        suffix: channel.segmentTitleSuffix,
      }),
      categoryId: segment.categoryId,
    });
  };

  // Neither failing should hold back the notification
  const [update, vod] = await Promise.allSettled([
    updateChannel(),
    segment.sendNotification ? getCurrentVodTimestampUrl(channelId) : null,
  ]);
  for (const result of [update, vod]) {
    if (result.status === "rejected") {
      console.error(
        `Error starting segment ${segment.id} in channel ${channelId}:`,
        result.reason,
      );
      captureException(result.reason, {
        tags: { "twitch.channel": channelId },
      });
    }
  }

  return {
    categoryName: segment.categoryName,
    isChannelUpdated: update.status === "fulfilled",
    sendNotification: segment.sendNotification,
    notification: {
      title: segment.title,
      text: getSegmentNotificationText(segment.description),
      imageUrl: segment.imageUrl ?? undefined,
      vodUrl: (vod.status === "fulfilled" && vod.value) || undefined,
    },
  };
}
