import { z } from "zod";

import type { YouTubeChannel } from "@alveusgg/database";

import { env } from "@/env";

import { getYouTubeChannelUrl } from "@/utils/youtube";

const PlaylistItemListResponseSchema = z.object({
  items: z.array(
    z.object({
      snippet: z.object({
        channelId: z.string(),
        title: z.string(),
        description: z.string(),
        channelTitle: z.string(),
        resourceId: z.object({
          kind: z.string(),
          videoId: z.string(),
        }),
      }),
      contentDetails: z.object({
        videoPublishedAt: z.coerce.date().optional(),
      }),
    }),
  ),
});

const fetchYouTubePlaylist = async (
  playlistId: string,
): Promise<YouTubeVideo[]> => {
  const apiKey = env.YOUTUBE_API_KEY;
  if (!apiKey) throw new Error("Missing YouTube API key");

  const requestURL = new URL(
    `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&maxResults=50`,
  );
  requestURL.searchParams.set("playlistId", playlistId);
  requestURL.searchParams.set("key", apiKey);

  const resp = await fetch(requestURL);
  if (!resp.ok) {
    throw new Error(`Failed to fetch YouTube feed: ${resp.statusText}`);
  }

  const json = await resp.json();

  return PlaylistItemListResponseSchema.parse(json).items.flatMap((item) => {
    const published = item.contentDetails.videoPublishedAt;
    if (!published) return [];

    return {
      id: item.snippet.resourceId.videoId,
      title: item.snippet.title,
      description: item.snippet.description,
      author: {
        id: item.snippet.channelId,
        name: item.snippet.channelTitle,
        uri:
          "https://youtube.com/channel/" +
          encodeURIComponent(item.snippet.channelId),
      },
      published,
    };
  });
};

export interface YouTubeVideo {
  id: string;
  title: string;
  description: string;
  author: { id: string; name: string; uri: string };
  published: Date;
}

const getChannelAuthor = ({
  channelId,
  name,
  handle,
}: YouTubeChannel): YouTubeVideo["author"] => ({
  id: channelId,
  name,
  uri: getYouTubeChannelUrl(handle),
});

export const fetchYouTubeVideosSafe = async (
  channel: YouTubeChannel,
): Promise<YouTubeVideo[]> => {
  const { channelId } = channel;
  if (!channelId.startsWith("UC"))
    throw new Error("Invalid YouTube channel ID");

  try {
    return (
      // Get the built-in videos playlist for the channel
      // This contains only long-form videos, not shorts or live streams (or VoDs)
      // See https://stackoverflow.com/a/76602819 for other playlist prefixes
      (await fetchYouTubePlaylist(channelId.replace(/^UC/, "UULF")))
        // If a title contains a hashtag, remove it as a precaution
        // We've seen YouTube accidentally include shorts in this playlist
        .filter((entry) => !/\W#\w/.test(entry.title))
        .map((entry) => ({ ...entry, author: getChannelAuthor(channel) }))
    );
  } catch (error) {
    console.error(
      `Failed to fetch YouTube videos for channel ${channelId}:`,
      error,
    );
    return [];
  }
};

const SearchSchema = z.object({
  kind: z.literal("youtube#searchListResponse"),
  pageInfo: z.object({
    totalResults: z.number(),
    resultsPerPage: z.number(),
  }),
  items: z.array(
    z.object({
      kind: z.literal("youtube#searchResult"),
      id: z.object({
        kind: z.literal("youtube#video"),
        videoId: z.string(),
      }),
      snippet: z.object({
        title: z.string(),
        description: z.string(),
        channelId: z.string(),
        channelTitle: z.string(),
        publishedAt: z.iso.datetime(),
        thumbnails: z.record(
          z.literal(["default", "medium", "high", "standard", "maxres"]),
          z
            .object({
              url: z.url(),
              width: z.number(),
              height: z.number(),
            })
            .optional(),
        ),
        liveBroadcastContent: z.literal(["none", "upcoming", "live"]),
      }),
    }),
  ),
});

export const fetchYouTubeLive = async (
  channel: YouTubeChannel,
): Promise<YouTubeVideo | null> => {
  const { channelId } = channel;
  const apiKey = env.YOUTUBE_API_KEY;
  if (!apiKey) throw new Error("Missing YouTube API key");

  if (!channelId.startsWith("UC"))
    throw new Error("Invalid YouTube channel ID");

  const resp = await fetch(
    `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${channelId}&eventType=live&type=video&key=${apiKey}`,
  );
  if (!resp.ok) {
    throw new Error(`Failed to fetch YouTube feed: ${resp.statusText}`);
  }

  const json = await resp.json();
  const parsed = SearchSchema.parse(json);

  const live = parsed.items[0];
  if (!live || live.snippet.liveBroadcastContent !== "live") {
    return null;
  }

  return {
    id: live.id.videoId,
    title: live.snippet.title,
    description: live.snippet.description,
    author: getChannelAuthor(channel),
    published: new Date(live.snippet.publishedAt),
  };
};

// Many ambassadors share a playlist, so each one is only fetched once per build
const PLAYLIST_CACHE_TTL_MS = 10 * 60 * 1000;
const playlistVideosCache = new Map<
  string,
  { expires: number; videos: Promise<YouTubeVideo[]> }
>();

export const fetchYouTubePlaylistSafe = async (
  playlistId: string,
): Promise<YouTubeVideo[]> => {
  if (!env.YOUTUBE_API_KEY) return [];

  let cached = playlistVideosCache.get(playlistId);
  if (!cached || cached.expires <= Date.now()) {
    cached = {
      expires: Date.now() + PLAYLIST_CACHE_TTL_MS,
      videos: fetchYouTubePlaylist(playlistId),
    };
    playlistVideosCache.set(playlistId, cached);
  }

  try {
    return await cached.videos;
  } catch (error) {
    if (playlistVideosCache.get(playlistId) === cached) {
      playlistVideosCache.delete(playlistId);
    }
    console.error(
      `Failed to fetch YouTube videos for playlist ${playlistId}:`,
      error,
    );
    return [];
  }
};
