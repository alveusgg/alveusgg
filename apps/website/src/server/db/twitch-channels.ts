import { type ChatAlertType, prisma } from "@alveusgg/database";

import { env } from "@/env";

import { sendChatMessage, sendChatMessageAsApp } from "@/server/apis/twitch";
import { refreshAccessToken } from "@/server/utils/oauth2";
import { captureException } from "@/server/utils/sentry";

import { channels } from "@/data/twitch";

/**
 * The Twitch account that posts the website's chat alerts, like pixel and
 * wishlist donations, and runs the chatbot. Set with TWITCH_ALERTS_USER_ID,
 * or AlveusGG if unset.
 */
export const getAlertsUserId = () =>
  env.TWITCH_ALERTS_USER_ID ?? channels.alveusgg.id;

async function getAlertsUserAccount() {
  const userId = getAlertsUserId();
  const account = await prisma.account.findFirst({
    where: {
      provider: "twitch",
      providerAccountId: userId,
    },
    select: {
      access_token: true,
    },
  });

  if (!account?.access_token) {
    throw new Error(`No Twitch account found for alerts user ${userId}`);
  }

  return { userId, accessToken: account.access_token };
}

// Sends a chat alert with the Chat Bot badge, falling back to the alerts
// user's own token if the app token can't send (e.g. missing user:bot scope)
export async function sendAlertChatMessage(
  broadcasterId: string,
  message: string,
) {
  try {
    await sendChatMessageAsApp(getAlertsUserId(), broadcasterId, message);
  } catch (err) {
    console.error(
      `Twitch chat alert as bot in channel ${broadcasterId} failed, falling back to user token:`,
      err,
    );
    captureException(err, { tags: { "twitch.channel": broadcasterId } });

    const { userId, accessToken } = await getAlertsUserAccount();
    await sendChatMessage(accessToken, userId, broadcasterId, message);
  }
}

// Turns one chat alert on or off for a channel
export async function setTwitchChannelChatAlert(
  channelId: string,
  alert: ChatAlertType,
  enabled: boolean,
) {
  if (enabled) {
    await prisma.twitchChannelChatAlert.createMany({
      data: [{ channelId, alert }],
      skipDuplicates: true,
    });
  } else {
    await prisma.twitchChannelChatAlert.deleteMany({
      where: { channelId, alert },
    });
  }
}

export async function getTwitchChannels() {
  return prisma.twitchChannel.findMany({
    include: {
      // This is sent to the admin UI, so leave out the tokens
      broadcasterAccount: {
        omit: { access_token: true, refresh_token: true, id_token: true },
        include: {
          user: true,
        },
      },
      moderatorAccount: {
        omit: { access_token: true, refresh_token: true, id_token: true },
        include: {
          user: true,
        },
      },
      chatAlerts: { select: { alert: true } },
    },
  });
}

export async function createTwitchChannel({
  channelId,
  username,
  label = username,
}: {
  channelId: string;
  username: string;
  label: string;
}) {
  return prisma.twitchChannel.create({
    data: {
      channelId,
      username,
      label,
    },
  });
}

export async function editTwitchChannel(
  channelId: string,
  { label }: { label?: string },
) {
  return prisma.twitchChannel.update({
    where: { channelId },
    data: { label },
  });
}

export async function deleteTwitchChannel(channelId: string) {
  return prisma.twitchChannel.delete({
    where: { channelId },
  });
}

export async function refreshTwitchChannels() {
  const [twitchChannels, alertsUserAccount] = await Promise.all([
    prisma.twitchChannel.findMany({
      include: {
        broadcasterAccount: true,
        moderatorAccount: true,
      },
    }),
    prisma.account.findFirst({
      where: { provider: "twitch", providerAccountId: getAlertsUserId() },
    }),
  ]);
  const accounts = [
    ...twitchChannels
      .map((channel) => [channel.broadcasterAccount, channel.moderatorAccount])
      .flat(),
    // The alerts user doesn't have to be linked to a channel to post in it
    alertsUserAccount,
  ];

  const seen = new Set<string>();
  for (const account of accounts) {
    // Handle a channel not having a linked account
    if (!account) continue;

    // Handle the same account being tied to multiple channels
    if (seen.has(account.id)) continue;
    seen.add(account.id);

    // Handle a tied account not having tokens for some reason
    if (!account.access_token || !account.refresh_token) {
      console.log(
        `Skipping refresh for ${account.id} - missing access token or refresh token`,
      );
      // Its channels can't use the account until it signs in again
      captureException(
        new Error("Skipped refreshing a Twitch account without tokens"),
        {
          level: "warning",
          tags: { "twitch.user": account.providerAccountId },
        },
      );
      continue;
    }

    await refreshAccessToken(
      "twitch",
      env.TWITCH_CLIENT_ID,
      env.TWITCH_CLIENT_SECRET,
      account.id,
      account.access_token,
      account.refresh_token,
      // Force the refresh if we're within 1hr of expiry
      !!(
        account.expires_at && account.expires_at - Date.now() / 1000 < 60 * 60
      ),
    ).catch((err) => {
      console.error(
        `Error refreshing access token for account ${account.id}:`,
        err,
      );
      captureException(err, {
        tags: { "twitch.user": account.providerAccountId },
      });
    });
  }
}
