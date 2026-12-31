import { prisma } from "@alveusgg/database";

export async function getStreamSegmentCommands() {
  return prisma.streamSegmentCommand.findMany({
    select: {
      name: true,
      segment: { select: { channels: { select: { channelId: true } } } },
    },
  });
}
