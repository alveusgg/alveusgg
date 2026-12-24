import { createBotCommand as createTwurpleBotCommand } from "@twurple/easy-bot";
import type { BotCommandContext } from "@twurple/easy-bot";

export type CommandHandler = (
  params: string[],
  context: BotCommandContext,
) => void | Promise<void>;

export const createBotCommand: typeof createTwurpleBotCommand = (
  name,
  handler,
  options,
) =>
  createTwurpleBotCommand(
    name,
    (params, context) => {
      const { channelId, sourceChannelId } = context.msg;
      if (sourceChannelId !== null && sourceChannelId !== channelId) return;

      return handler(params, context);
    },
    options,
  );
