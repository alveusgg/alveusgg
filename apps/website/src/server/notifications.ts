import { TRPCError } from "@trpc/server";

import { type Notification, prisma } from "@alveusgg/database";

import { env } from "@/env";

import { triggerDiscordChannelWebhook } from "@/server/outgoing-webhooks";
import { enqueue } from "@/server/utils/queue";

import type { NotificationCategory } from "@/data/notifications";
import {
  defaultTag,
  defaultTitle,
  notificationCategories,
} from "@/data/notifications";

import { escapeLinksForDiscord, getDiscordTimestamp } from "@/utils/discord";
import { getLinkDisplayText } from "@/utils/link-display";

type CreateNotificationData = {
  tag: string;
  text?: string;
  linkUrl?: string;
  title?: string;
  imageUrl?: string;
  vodUrl?: string;
  scheduledStartAt?: Date | null;
  scheduledEndAt?: Date | null;
  isPush?: boolean;
  isDiscord?: boolean;
};

const exponentialDelays = Array(env.PUSH_MAX_ATTEMPTS)
  .fill(0)
  .map((_, i) => env.PUSH_RETRY_DELAY_MS * Math.pow(2, i + 1));

function getNotificationExpiration(
  data: CreateNotificationData,
  tagConfig: NotificationCategory,
) {
  if (data.scheduledEndAt) {
    return new Date(
      data.scheduledEndAt.getTime() + tagConfig.ttl_after_event * 1000,
    );
  } else {
    const now = new Date();
    return new Date(now.getTime() + tagConfig.ttl * 1000);
  }
}

export async function rejectDuplicateNotification(
  data: CreateNotificationData,
) {
  const previous = await prisma.notification.findFirst({
    where: { createdAt: { gt: new Date(Date.now() - 5 * 60 * 1000) } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  if (
    previous &&
    (previous.title || "") === (data.title || "") &&
    previous.message === (data.text || "") &&
    (previous.linkUrl || "") === (data.linkUrl || "") &&
    previous.imageUrl === (data.imageUrl || null) &&
    // Intentionally ignore the VOD URL when checking for duplicates, as a duplicate Twitch command will have a new timestamp
    previous.tag === data.tag &&
    previous.scheduledStartAt?.getTime() === data.scheduledStartAt?.getTime() &&
    previous.scheduledEndAt?.getTime() === data.scheduledEndAt?.getTime() &&
    previous.isPush === (data.isPush ?? false) &&
    previous.isDiscord === (data.isDiscord ?? false)
  ) {
    throw new TRPCError({
      code: "CONFLICT",
      message:
        "An identical notification was just sent. Wait five minutes before sending it again.",
    });
  }
}

export async function createNotification(data: CreateNotificationData) {
  const tagConfig = notificationCategories.find((cat) => cat.tag === data.tag);
  if (tagConfig === undefined) {
    throw Error("Notification tag unknown!");
  }

  const expiresAt = getNotificationExpiration(data, tagConfig);
  return prisma.notification.create({
    data: {
      title: data.title,
      expiresAt: expiresAt,
      message: data.text || "",
      linkUrl: data.linkUrl,
      imageUrl: data.imageUrl || null,
      vodUrl: data.vodUrl || null,
      tag: data.tag,
      urgency: tagConfig.urgency,
      scheduledStartAt: data.scheduledStartAt || null,
      scheduledEndAt: data.scheduledEndAt || null,
      isPush: data.isPush || false,
      isDiscord: data.isDiscord || false,
    },
  });
}

export async function sendNotification(notification: Notification) {
  await Promise.allSettled([
    notification.isPush && sendNotificationPushes(notification),
    notification.isDiscord && sendDiscordNotifications(notification),
  ]);
}

export async function copyNotification(notificationId: string) {
  const oldNotification = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!oldNotification) return;

  return createNotification({
    tag: oldNotification.tag || defaultTag,
    title: oldNotification.title || defaultTitle,
    imageUrl: oldNotification.imageUrl || undefined,
    linkUrl: oldNotification.linkUrl || undefined,
    vodUrl: oldNotification.vodUrl || undefined,
    text: oldNotification.message,
    scheduledEndAt: oldNotification.scheduledEndAt,
    scheduledStartAt: oldNotification.scheduledStartAt,
    isPush: oldNotification.isPush,
    isDiscord: oldNotification.isDiscord,
  });
}

export async function retryPendingNotificationPushes() {
  const requests = [];
  let lastPush: { notificationId: string; subscriptionId: string } | undefined;
  const now = new Date();
  const retryConditions = exponentialDelays.map((delay, attempts) => ({
    attempts: attempts,
    failedAt: { lte: new Date(now.getTime() - delay) },
  }));

  while (true) {
    const pendingPushes = await prisma.notificationPush.findMany({
      select: {
        notificationId: true,
        subscriptionId: true,
        expiresAt: true,
        attempts: true,
      },
      where: {
        processingStatus: "PENDING",
        expiresAt: { gte: now },
        OR: retryConditions,
        // Workers can move earlier pushes out of PENDING between batches.
        // Continue after the last pair even if it no longer matches.
        AND: lastPush
          ? {
              OR: [
                { notificationId: { gt: lastPush.notificationId } },
                {
                  notificationId: lastPush.notificationId,
                  subscriptionId: { gt: lastPush.subscriptionId },
                },
              ],
            }
          : undefined,
      },
      orderBy: [{ notificationId: "asc" }, { subscriptionId: "asc" }],
      take: env.PUSH_BATCH_SIZE,
    });

    lastPush = pendingPushes.at(-1);
    if (!lastPush) {
      break;
    }

    requests.push(
      enqueue("batchedRetryNotificationPushes", {
        pushes: pendingPushes.map((push) => ({
          ...push,
          expiresAt: push.expiresAt.getTime(),
        })),
      }),
    );
  }

  await Promise.allSettled(requests);
}

async function sendNotificationPushes(notification: Notification) {
  // Get subscriptions in batches and delegate them to separate workers
  const requests = [];
  let lastId: string | undefined;
  while (true) {
    const subscriptions = await prisma.pushSubscription.findMany({
      select: { id: true },
      where: {
        // Expired subscriptions are marked as deleted while we're still going
        // through the batches, so using an offset would skip active ones
        id: { gt: lastId },
        deletedAt: null,
        p256dh: { not: { equals: null } },
        auth: { not: { equals: null } },
        tags: notification.tag
          ? {
              some: {
                name: notification.tag,
                value: "1",
              },
            }
          : undefined,
      },
      orderBy: { id: "asc" },
      take: env.PUSH_BATCH_SIZE,
    });

    lastId = subscriptions.at(-1)?.id;
    if (!lastId) {
      break;
    }

    requests.push(
      enqueue("batchedCreateNotificationPushes", {
        notificationId: notification.id,
        expiresAt: notification.expiresAt.getTime(),
        subscriptionIds: subscriptions.map((s) => s.id),
      }),
    );

    // Delay between batches to avoid rate limiting
    await new Promise((resolve) =>
      setTimeout(resolve, env.PUSH_BATCH_DELAY_MS),
    );
  }

  await Promise.allSettled(requests);
}

async function sendDiscordNotifications({
  tag,
  id,
  title,
  message,
  expiresAt,
  linkUrl,
  imageUrl,
  scheduledStartAt,
  scheduledEndAt,
}: Notification) {
  const notificationPageLink = new URL(
    `/notifications/${id}`,
    env.NEXT_PUBLIC_BASE_URL,
  ).toString();

  let webhookUrls: string[] = [];
  let toEveryone = false;
  switch (tag) {
    case "stream":
      webhookUrls =
        env.DISCORD_CHANNEL_WEBHOOK_URLS_STREAM_NOTIFICATION || webhookUrls;
      toEveryone = env.DISCORD_CHANNEL_WEBHOOK_TO_EVERYONE_STREAM_NOTIFICATION;
      break;
    case "announcements":
      webhookUrls =
        env.DISCORD_CHANNEL_WEBHOOK_URLS_ANNOUNCEMENT || webhookUrls;
      toEveryone = false;
      title = `Announcement: ${title}`;
      if (scheduledStartAt) {
        title += ` – ${getDiscordTimestamp(scheduledStartAt)}`;
        if (scheduledEndAt) {
          title += ` - ${getDiscordTimestamp(scheduledEndAt)}`;
        }
      }
      if (linkUrl) {
        message += ` @ [${getLinkDisplayText(linkUrl)}](${notificationPageLink})`;
      }
      linkUrl = null;
      break;
    default:
  }

  message = escapeLinksForDiscord(message);

  const tasks = [];
  for (const webhookUrl of webhookUrls) {
    tasks.push(
      triggerDiscordChannelWebhook({
        contentTitle: title ?? undefined,
        contentMessage: message,
        contentLink: linkUrl ? notificationPageLink : undefined,
        contentLinkLabel: linkUrl ?? undefined,
        imageUrl: imageUrl ?? undefined,
        webhookUrl,
        expiresAt,
        toEveryone,
      }).then(async (webhook) => {
        await prisma.notificationDiscordChannelWebhook.create({
          data: {
            notificationId: id,
            outgoingWebhookId: webhook.id,
          },
        });
        return webhook;
      }),
    );
  }

  await Promise.allSettled(tasks);
}
