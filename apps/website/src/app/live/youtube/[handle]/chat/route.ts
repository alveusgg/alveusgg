import { fetchYouTubeLive } from "@/server/apis/youtube";
import { getYouTubeChannelByHandle } from "@/server/db/youtube-channels";

// Equivalent redirect for /live/twitch/chat
export async function GET(
  _request: Request,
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

    const video = await fetchYouTubeLive(channel);
    if (!video) {
      return new Response("No live video found", { status: 404 });
    }
    const link = `https://www.youtube.com/live_chat?is_popout=1&v=${video.id}`;

    return new Response(link, {
      // Temporary redirect to the live chat as the video id changes
      status: 302,
      headers: {
        Location: link,
        Refresh: `0;url=${link}`,
        // Response can be cached for 5 minutes
        "Cache-Control": "max-age=300, s-maxage=300, must-revalidate",
        "X-Generated-At": new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error("Error getting YouTube live", err);
    return new Response("YouTube data not available", { status: 500 });
  }
}
