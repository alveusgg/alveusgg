import * as Sentry from "@sentry/node";
import { BotCommand, type BotCommandContext } from "@twurple/easy-bot";

import { getStreamSegmentCommands } from "@/db/stream-segments";
import { checkUserIsAllowedToStartSegments } from "@/users";
import { ApiError } from "@/website-api";
import { startStreamSegment } from "@/website-api/stream-segments";

import {
  getPendingNotification,
  queueNotification,
} from "@/bot/commands/notification";
import { type CommandHandler, runCommand } from "@/bot/commands/shared/command";

const cacheDuration = 30_000;

let channelIdsByCommand = new Map<string, string[]>();
let cacheExpiresAt = 0;
let refreshing: Promise<void> | undefined;

async function refreshCommands() {
  try {
    const commands = await getStreamSegmentCommands();
    channelIdsByCommand = new Map(
      commands.map(({ name, segment }) => [
        name,
        segment.channels.map(({ channelId }) => channelId),
      ]),
    );
  } catch (e) {
    // Keep using the commands we know until the next refresh
    console.error("Failed to load stream segment commands", e);
    Sentry.captureException(e, { tags: { command: "segment" } });
  } finally {
    cacheExpiresAt = Date.now() + cacheDuration;
    refreshing = undefined;
  }
}

async function isSegmentCommand(command: string, channelId: string) {
  if (cacheExpiresAt <= Date.now()) {
    refreshing ??= refreshCommands();
    await refreshing;
  }
  return !!channelIdsByCommand.get(command)?.includes(channelId);
}

const segmentCommand: CommandHandler = async (
  [command = ""],
  { broadcasterId, broadcasterName, msg, reply },
) => {
  const previousNotification = getPendingNotification(broadcasterId);

  // Anything starting with the prefix ends up here, most of it is for other bots
  if (!(await isSegmentCommand(command, broadcasterId))) return;
  if (!(await checkUserIsAllowedToStartSegments(msg.userInfo))) return;

  let segment: Awaited<ReturnType<typeof startStreamSegment>>;
  try {
    segment = await startStreamSegment(command, broadcasterId);
  } catch (e) {
    console.error(`Failed to start segment !${command}`, e);
    Sentry.captureException(e, {
      tags: { command: "segment", channel: broadcasterName },
    });
    reply(
      e instanceof ApiError
        ? `MADGIES failed to start segment (${e.summary})`
        : "MADGIES failed to start segment",
    );
    return;
  }

  const { categoryName, isChannelUpdated, sendNotification, notification } =
    segment;
  console.log(
    `${msg.userInfo.userName} started ${notification.title} in ${broadcasterName}`,
  );
  // Wait for it to be sent, so that it's always above the notification reply
  await reply(
    isChannelUpdated
      ? `poggSpin set title to ${notification.title} and category to ${categoryName}`
      : "MADGIES failed to set title and category, please set them manually",
  );

  if (!sendNotification) {
    const image = notification.imageUrl
      ? ` --image=${notification.imageUrl}`
      : "";
    reply(
      `mojjcheck no notification queued, send one with: ` +
        `!notify ${notification.title} | ${notification.text}${image}`,
    );
    return;
  }

  // A mod may have queued their own notification while we were waiting
  const currentNotification = getPendingNotification(broadcasterId);
  if (currentNotification && currentNotification !== previousNotification) {
    return;
  }

  queueNotification(broadcasterId, broadcasterName, { ...notification, reply });
};

/**
 * Segments are managed on the website, so instead of registering a command for
 * each, this matches every command and passes its name on as first parameter.
 */
class SegmentCommand extends BotCommand {
  name = "segment";

  override match(line: string, prefix: string) {
    if (!line.startsWith(prefix)) return null;
    const [command = "", ...params] = line.slice(prefix.length).split(" ");
    return [command.toLowerCase(), ...params];
  }

  async execute(params: string[], context: BotCommandContext) {
    await runCommand(this.name, segmentCommand, params, context);
  }
}

export async function createSegmentCommands() {
  return [new SegmentCommand()];
}
