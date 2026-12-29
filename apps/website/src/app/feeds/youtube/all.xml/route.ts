import { env } from "@/env";

import { getYouTubeChannels } from "@/server/db/youtube-channels";

import { getYouTubeRssFeedContent } from "@/utils/rss-feed";

export async function GET() {
  try {
    const videoFeedContent = await getYouTubeRssFeedContent(
      {
        title: "Alveus Sanctuary - All YouTube Videos",
        description:
          "A feed for all new videos on all Alveus Sanctuary YouTube channels",
        id: "alveus:youtube:channel:all",
        link: env.NEXT_PUBLIC_BASE_URL,
      },
      await getYouTubeChannels(),
    );

    return new Response(videoFeedContent, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        // Response can be cached for 5 minutes
        "Cache-Control": "max-age=300, s-maxage=300, must-revalidate",
        "X-Generated-At": new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error("Error getting YouTube videos", err);
    return new Response("YouTube data not available", { status: 500 });
  }
}
