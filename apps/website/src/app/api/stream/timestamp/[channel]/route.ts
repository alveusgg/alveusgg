import { getCurrentVodTimestampUrl } from "@/server/apis/twitch";

import { channels, isChannel } from "@/data/twitch";

// API for chat bot
export async function GET(
  request: Request,
  {
    params,
  }: {
    params: Promise<{
      channel: string;
    }>;
  },
) {
  const { channel } = await params;
  if (!isChannel(channel) || !Object.hasOwn(channels, channel)) {
    return new Response("Twitch channel not available", { status: 404 });
  }

  try {
    const url = await getCurrentVodTimestampUrl(channels[channel].id);
    const resp = url ?? "Twitch timestamp not available";

    return new Response(resp, {
      headers: {
        // Response can be cached for 30 seconds
        "Cache-Control": "max-age=30, s-maxage=30, must-revalidate",
        "X-Generated-At": new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error("Error getting Twitch timestamp", err);
    return new Response("Twitch timestamp not available", { status: 500 });
  }
}
