import {
  notificationTextMaxLength,
  notificationTitleMaxLength,
  notificationUrlMaxLength,
} from "@/data/notifications";

const notificationIntro = "Live Now";
const notificationIntroSeparator = " - ";

const streamTitleMaxLength = 140; // Limit set by Twitch

export const segmentTitleMaxLength = notificationTitleMaxLength;
export const segmentDescriptionMaxLength =
  notificationTextMaxLength -
  `${notificationIntro}${notificationIntroSeparator}`.length;
export const segmentImageUrlMaxLength = notificationUrlMaxLength;
export const segmentTitlePrefixMaxLength = 30;
export const segmentTitleSuffixMaxLength = 100;

export const segmentCommandRegex = /^[a-z0-9_]{2,50}$/;

/** Commands are stored without the "!", and matched ignoring case. */
export const normalizeSegmentCommand = (command: string) =>
  command.trim().replace(/^!/, "").toLowerCase();

type StreamTitleParts = {
  title: string;
  prefix?: string | null;
  suffix?: string | null;
};

/**
 * The title set on Twitch. The suffix is left out if it doesn't fit, so that
 * a long segment title never stops the stream title from being updated.
 */
export function getSegmentStreamTitle({
  title,
  prefix,
  suffix,
}: StreamTitleParts) {
  const base = prefix ? `${prefix} ${title}` : title;
  const full = suffix ? `${base} | ${suffix}` : base;
  return full.length <= streamTitleMaxLength ? full : base;
}

export const getSegmentNotificationText = (description: string) =>
  description
    ? `${notificationIntro}${notificationIntroSeparator}${description}`
    : notificationIntro;
