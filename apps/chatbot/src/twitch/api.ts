import { ApiClient } from "@twurple/api";

import { env } from "@/env";
import { getAuthProvider } from "@/twitch/auth";

let api: ApiClient;

async function createApi() {
  const authProvider = await getAuthProvider();
  return new ApiClient({ authProvider });
}

async function getApi() {
  if (!api) {
    api = await createApi();
  }

  return api;
}

export async function getChannelInfoById(userId: string) {
  const api = await getApi();
  return api.channels.getChannelInfoById(userId);
}

// Sending with an app token gives the message the Chat Bot badge
export async function sendBotChatMessage(
  broadcasterId: string,
  message: string,
  replyParentMessageId?: string,
) {
  const api = await getApi();
  return api.chat.sendChatMessageAsApp(
    env.BOT_USER_ID,
    broadcasterId,
    message,
    {
      replyParentMessageId,
    },
  );
}
