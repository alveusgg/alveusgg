import { type CalendarEvent } from "@alveusgg/database";

import { channels } from "@/data/twitch";
import { channels as youtubeChannels } from "@/data/youtube";

import { getLinkDisplayText } from "@/utils/link-display";

type StandardCategory = {
  name: string;
  color: string;
};

export const standardCategories: StandardCategory[] = [
  {
    name: "Alveus Regular Stream",
    color: "bg-yellow-200 hover:bg-yellow-300 group-hover:bg-yellow-300",
  },
  {
    name: "Alveus Special Stream",
    color: "bg-green-100 hover:bg-green-200 group-hover:bg-green-200",
  },
  {
    name: "Alveus Collaboration Stream",
    color: "bg-blue-100 hover:bg-blue-50 group-hover:bg-blue-50",
  },
  {
    name: "Alveus Ambassador Birthday",
    color: "bg-pink-100 hover:bg-pink-200 group-hover:bg-pink-200",
  },
  {
    name: "Alveus YouTube Video",
    color: "bg-red-50 hover:bg-red-100 group-hover:bg-red-100",
  },
  {
    name: "Maya Stream",
    color: "bg-gray-200 hover:bg-gray-300 group-hover:bg-gray-300",
  },
  {
    name: "Maya YouTube Video",
    color: "bg-red-100 hover:bg-red-50 group-hover:bg-red-50",
  },
] as const;

export const getStandardCategoryColor = (category: string) =>
  standardCategories.find(
    (c) => c.name.toLowerCase() === category.toLowerCase().trim(),
  )?.color ?? "bg-gray-100 hover:bg-gray-300 group-hover:bg-gray-300";

type FrequentLink = {
  label: string;
  url: string;
};

export const frequentLinks: FrequentLink[] = [
  {
    label: "Alveus Twitch",
    url: `https://twitch.tv/${channels.alveus.username}`,
  },
  {
    label: "Alveus YouTube",
    url: youtubeChannels.alveus.uri,
  },
  {
    label: "Maya Twitch",
    url: `https://twitch.tv/${channels.maya.username}`,
  },
  {
    label: "Maya YouTube",
    url: "https://youtube.com/@mayahiga",
  },
] as const;

const truncate = (value: string, max: number) => {
  if (value.length <= max) return value;

  for (const pattern of [" - ", " | ", ": "]) {
    const index = value.indexOf(pattern);
    if (index !== -1 && index < max) return value.slice(0, index);
  }

  return value.slice(0, max - 3) + "…";
};

// Used for the overlay + Twitch sync, showing the title + link (if not the Twitch channel)
export const getFormattedTitle = (
  event: CalendarEvent,
  channel?: string,
  length?: number,
) => {
  const title = length ? truncate(event.title, length) : event.title;
  // Match the whole login, so a channel name doesn't also match longer names
  return channel &&
    new RegExp(`twitch\\.tv\\/${channel}(?![a-z0-9_])`, "i").test(event.link)
    ? title
    : `${title} @ ${getLinkDisplayText(event.link)}`;
};
