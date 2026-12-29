import { fetchYouTubeVideosSafe } from "@/server/apis/youtube";
import { getYouTubeChannelByHandle } from "@/server/db/youtube-channels";

// API for chat bot
export async function GET(
  request: Request,
  {
    params,
  }: {
    params: Promise<{
      handle: string;
    }>;
  },
) {
  const { handle } = await params;

  try {
    const channel = await getYouTubeChannelByHandle(handle);
    if (!channel) {
      return new Response("YouTube channel not available", { status: 404 });
    }

    const videos = await fetchYouTubeVideosSafe(channel);
    const latest = videos.sort(
      (a, b) => b.published.getTime() - a.published.getTime(),
    )[0];
    const resp = latest
      ? `${latest.title} - https://youtu.be/${latest.id}`
      : "No videos found";

    return new Response(resp, {
      headers: {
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
