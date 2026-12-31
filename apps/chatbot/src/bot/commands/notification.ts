import * as Sentry from "@sentry/node";

import { checkUserIsAllowedToSendNotifications } from "@/users";
import { getChannelInfoById } from "@/twitch/api";
import { safeParsePartialURL } from "@/utils/safeParsePartialURL";
import { ApiError } from "@/website-api";
import {
  createNotification,
  notificationTextMaxLength,
  notificationTitleMaxLength,
  notificationUrlMaxLength,
} from "@/website-api/notifications";

import {
  createBotCommand,
  type CommandHandler,
} from "@/bot/commands/shared/command";
import { createOptions } from "@/bot/commands/shared/options";

const defaultNotificationTitle = "Live Now";

type PendingNotification = {
  tag: "stream";
  text?: string;
  linkUrl?: string;
  imageUrl?: string;
  vodUrl?: string;
  title: string;
  timeout?: ReturnType<typeof setTimeout>;
  isPush: boolean;
  isDiscord: boolean;
  reply: (message: string) => void;
};

// These URLs are likely not meant to be used as notification links without a path
const partialUrlFilterList = ["https://twitch.tv/", "https://youtube.com/"];

const options = createOptions({
  help: {
    type: "boolean",
    default: false,
  },
  "no-discord": {
    type: "boolean",
    help: "Do not post in Discord",
    default: false,
  },
  "no-push": {
    type: "boolean",
    help: "Do not send a push",
    default: false,
  },
  image: {
    type: "url",
    help: "Set the image URL",
  },
  vod: {
    type: "url",
    help: "Set the VoD URL",
  },
});

const getChannelUrl = (broadcasterName: string) =>
  `https://twitch.tv/${broadcasterName}`;

function parseOptionalLinkUrl(broadcasterName: string, params: string[]) {
  let linkUrl = getChannelUrl(broadcasterName);
  let restParams = params;
  const maybeUrl = safeParsePartialURL(params[0]);
  if (maybeUrl && !partialUrlFilterList.includes(maybeUrl)) {
    linkUrl = maybeUrl;
    restParams = params.slice(1);
  }
  return { linkUrl, restParams };
}

function parseTitleAndText(params: string[]) {
  const textParts = params.join(" ").split("|");
  const title = textParts[0]?.trim();
  const text = textParts.slice(1).join("/").trim();
  return { title, text };
}

const graphemeSegmenter = new Intl.Segmenter(undefined, {
  granularity: "grapheme",
});

function truncate(value: string, maxLength: number) {
  if (value.length <= maxLength) return value;

  let end = 0;
  for (const { index, segment } of graphemeSegmenter.segment(value)) {
    const next = index + segment.length;
    if (next >= maxLength) break;
    end = next;
  }

  return `${value.slice(0, end).trimEnd()}…`;
}

function renderPendingNotification(notification: PendingNotification) {
  return [
    notification.tag,
    notification.title,
    notification.text,
    notification.linkUrl,
    notification.imageUrl ? "has image" : null,
    notification.vodUrl ? "has VoD" : null,
    notification.isPush ? "will push" : null,
    notification.isDiscord ? "will post in discord" : null,
  ]
    .filter((a) => a?.trim())
    .join(" | ");
}

function sendPendingNotification(
  notification: PendingNotification,
  channel: string,
  reply: (message: string) => void,
) {
  const startedAt = Date.now();
  createNotification({
    tag: notification.tag,
    text: notification.text,
    linkUrl: notification.linkUrl,
    title: notification.title,
    isDiscord: notification.isDiscord,
    isPush: notification.isPush,
    imageUrl: notification.imageUrl,
    vodUrl: notification.vodUrl,
  })
    .then(() => {
      reply("poggSpin sent notification");
    })
    .catch((e) => {
      // The website rejects notifications identical to one sent in the last five minutes
      if (e instanceof ApiError && e.status === 409) {
        reply(
          "mayaHalt an identical notification was sent in the last five minutes",
        );
        return;
      }

      const elapsed = Date.now() - startedAt;
      console.error(`Failed to send notification after ${elapsed}ms`, e);
      Sentry.captureException(e, {
        tags: { command: "notification", channel },
        contexts: {
          notification: {
            tag: notification.tag,
            isPush: notification.isPush,
            isDiscord: notification.isDiscord,
          },
        },
      });
      reply(
        e instanceof ApiError
          ? `MADGIES failed to send notification (${e.summary})`
          : "MADGIES failed to send notification",
      );
    });
}

const pendingNotifications = new Map<string, PendingNotification>();

export const getPendingNotification = (broadcasterId: string) =>
  pendingNotifications.get(broadcasterId);

function clearPendingNotification(
  broadcasterId: string,
  notifyPreviousCommand = false,
) {
  const pendingNotification = pendingNotifications.get(broadcasterId);
  if (!pendingNotification) return false;

  if (pendingNotification.timeout) {
    clearTimeout(pendingNotification.timeout);
  }
  pendingNotifications.delete(broadcasterId);

  if (notifyPreviousCommand) {
    pendingNotification.reply("poggSpin cancelled notification");
  }

  return true;
}

function schedulePendingNotification(
  broadcasterId: string,
  broadcasterName: string,
  pendingNotification: PendingNotification,
) {
  const { reply } = pendingNotification;

  pendingNotification.timeout = setTimeout(() => {
    if (pendingNotifications.get(broadcasterId) !== pendingNotification) {
      return;
    }

    pendingNotifications.delete(broadcasterId);
    sendPendingNotification(pendingNotification, broadcasterName, reply);
  }, 60_000);

  reply(
    `PauseChamp queued notification: ${renderPendingNotification(
      pendingNotification,
    )} | will send in 1 minute; use !notify cancel to cancel`,
  );
}

/** Queues a stream notification, replacing the channel's pending one. */
export function queueNotification(
  broadcasterId: string,
  broadcasterName: string,
  notification: Pick<
    PendingNotification,
    "title" | "text" | "imageUrl" | "vodUrl" | "reply"
  >,
) {
  const pendingNotification: PendingNotification = {
    ...notification,
    tag: "stream",
    linkUrl: getChannelUrl(broadcasterName),
    isPush: true,
    isDiscord: true,
  };

  clearPendingNotification(broadcasterId, true);
  pendingNotifications.set(broadcasterId, pendingNotification);
  schedulePendingNotification(
    broadcasterId,
    broadcasterName,
    pendingNotification,
  );
}

export async function createNotificationCommands() {
  const notificationCommand: CommandHandler = async (
    params,
    { broadcasterId, broadcasterName, userId, reply },
  ) => {
    const isMod = await checkUserIsAllowedToSendNotifications(userId);
    if (!isMod) {
      reply("mayaHalt you are not allowed to send notifications");
      return;
    }

    const {
      restParams: paramsWithoutOptions,
      values: optionValues,
      errors,
    } = options.parseParams(params);

    if (optionValues.help) {
      reply(
        `Usage: !notify [link] [title] [|text] | ` +
          `Cancel: !notify cancel | ` +
          `Notifications are sent automatically after 1 minute | ` +
          `Arguments: link = URL | ` +
          `Options: ${options.renderHelp()}`,
      );
      return;
    }

    if (errors.length) {
      reply(`Error: ${errors.join(", ")}`);
      return;
    }

    if (
      paramsWithoutOptions.length === 1 &&
      paramsWithoutOptions[0]?.toLowerCase() === "cancel"
    ) {
      if (clearPendingNotification(broadcasterId)) {
        reply("poggSpin cancelled notification");
      } else {
        reply("mojjcheck no pending notification");
      }
      return;
    }

    const { linkUrl, restParams } = parseOptionalLinkUrl(
      broadcasterName,
      paramsWithoutOptions,
    );
    const { title, text } = parseTitleAndText(restParams);

    if (title && title.length > notificationTitleMaxLength) {
      reply(
        `Error: title must be at most ${notificationTitleMaxLength} characters`,
      );
      return;
    }
    if (text.length > notificationTextMaxLength) {
      reply(
        `Error: text must be at most ${notificationTextMaxLength} characters`,
      );
      return;
    }

    for (const [name, url] of Object.entries({
      link: linkUrl,
      image: optionValues.image,
      vod: optionValues.vod,
    })) {
      if (url && url.length > notificationUrlMaxLength) {
        reply(
          `Error: ${name} URL must be at most ${notificationUrlMaxLength} characters`,
        );
        return;
      }
    }

    const pendingNotification: PendingNotification = {
      tag: "stream",
      linkUrl,
      title: title || defaultNotificationTitle,
      text,
      isPush: !optionValues["no-push"],
      isDiscord: !optionValues["no-discord"],
      imageUrl: optionValues.image,
      vodUrl: optionValues.vod,
      reply,
    };

    clearPendingNotification(broadcasterId, true);
    pendingNotifications.set(broadcasterId, pendingNotification);

    if (!title) {
      try {
        const channelInfo = await getChannelInfoById(broadcasterId);
        if (channelInfo) {
          pendingNotification.title = truncate(
            channelInfo.title.split("|")[0]?.trim() || defaultNotificationTitle,
            notificationTitleMaxLength,
          );
          pendingNotification.text = truncate(
            channelInfo.gameName,
            notificationTextMaxLength,
          );
        }
      } catch (error) {
        if (pendingNotifications.get(broadcasterId) !== pendingNotification) {
          return;
        }

        pendingNotifications.delete(broadcasterId);
        console.error(error);
        Sentry.captureException(error, {
          tags: { command: "notification", channel: broadcasterName },
        });
        reply("MADGIES failed to fetch stream information");
        return;
      }
    }

    if (pendingNotifications.get(broadcasterId) !== pendingNotification) {
      return;
    }

    schedulePendingNotification(
      broadcasterId,
      broadcasterName,
      pendingNotification,
    );
  };

  return [
    createBotCommand("notify", notificationCommand),
    createBotCommand("notification", notificationCommand),
  ];
}
