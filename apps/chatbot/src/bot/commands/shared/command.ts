import * as Sentry from "@sentry/node";
import { createBotCommand as createTwurpleBotCommand } from "@twurple/easy-bot";
import type { BotCommandContext } from "@twurple/easy-bot";

import { sendBotChatMessage } from "@/twitch/api";

export type CommandHandler = (
  params: string[],
  context: BotCommandContext,
) => void | Promise<void>;

export const runCommand = (
  name: string,
  handler: CommandHandler,
  params: string[],
  context: BotCommandContext,
) => {
  const { channelId, sourceChannelId } = context.msg;
  if (sourceChannelId !== null && sourceChannelId !== channelId) return;

  const ircReply = context.reply;
  context.reply = async (text) => {
    try {
      await sendBotChatMessage(context.broadcasterId, text, context.msg.id);
    } catch (e) {
      console.error("Failed to send reply as bot, falling back to IRC", e);
      Sentry.captureException(e, {
        tags: { command: name, channel: context.broadcasterName },
      });
      await ircReply(text);
    }
  };

  return handler(params, context);
};

export const createBotCommand: typeof createTwurpleBotCommand = (
  name,
  handler,
  options,
) =>
  createTwurpleBotCommand(
    name,
    (params, context) => runCommand(name, handler, params, context),
    options,
  );
