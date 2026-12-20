import { Transition } from "@headlessui/react";
import type { ChatMessage } from "@twurple/chat";
import type { GetStaticProps, InferGetStaticPropsType, NextPage } from "next";
import { useRouter } from "next/router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { prisma } from "@alveusgg/database";

import { env } from "@/env";

import { type Clip, getClips } from "@/server/apis/twitch";

import { channels } from "@/data/twitch";

import { queryArray } from "@/utils/array";
import { classes } from "@/utils/classes";

import useChat from "@/hooks/chat";

async function getTwitchClips(
  userAccessToken: string,
  userId: string,
  start: Date,
  end: Date,
  views: number,
) {
  let cursor;
  const clips: Clip[] = [];

  while (true) {
    const response = await getClips(
      userAccessToken,
      userId,
      start,
      end,
      cursor,
    );
    if (response === null) break;

    // Filter the clips by the minimum number of views
    const filtered = response.data.filter((clip) => clip.view_count > views);
    clips.push(...filtered);

    // Twitch guarantees clips are returned in descending order of view count
    // So, if we have a clip with less views than the minimum, we can stop
    if (filtered.length !== response.data.length) break;

    cursor = response.pagination.cursor;
    if (!cursor) break;
  }

  return clips;
}

interface ClipData {
  id: string;
  title: string;
  creator: string;
  created: string;
  duration: number;
}

export const getStaticProps: GetStaticProps<{
  clips: ClipData[];
}> = async () => {
  try {
    // Get auth for the Twitch account
    const twitchChannel = await prisma.twitchChannel.findUnique({
      where: { channelId: channels.alveus.id },
      select: {
        broadcasterAccount: {
          select: {
            access_token: true,
          },
        },
      },
    });
    if (!twitchChannel?.broadcasterAccount?.access_token) {
      throw new Error("No Twitch account found");
    }

    // Get clips within the last year, older than a week, with at least 100 views
    // And get clips beyond a year that have at least 2000 views
    const start = new Date();
    start.setFullYear(start.getFullYear() - 1);
    const end = new Date();
    end.setDate(end.getDate() - 7);
    const recentClips = await getTwitchClips(
      twitchChannel.broadcasterAccount.access_token,
      channels.alveus.id,
      start,
      end,
      100,
    );
    const olderClips = await getTwitchClips(
      twitchChannel.broadcasterAccount.access_token,
      channels.alveus.id,
      new Date(0),
      start,
      2000,
    );
    const { clips } = recentClips.concat(olderClips).reduce(
      ({ clips, ids }, clip) => {
        if (!ids.has(clip.id)) {
          ids.add(clip.id);
          clips.push(clip);
        }
        return { clips, ids };
      },
      { clips: [] as Clip[], ids: new Set<string>() },
    );
    console.log(`Fetched ${clips.length} clips`);

    // Filter out any clips marked to be excluded
    const excludedClips = new Set(env.TWITCH_EXCLUDED_CLIPS);
    const excludedPhrases = [
      "animal ambassador 24/7",
      "seizure",
      "for staff",
      "nilla",
      "limp",
      "puke",
      "vomit",
      "(th|f)rew up",
      "throw(s|ing)? up",
    ];
    const excludedTitle = new RegExp(
      `\\b(${excludedPhrases.join("|")})\\b`,
      "i",
    );

    const filtered = clips.filter(
      (clip) =>
        !excludedClips.has(clip.id) &&
        clip.title.length > 1 &&
        !excludedTitle.test(clip.title),
    );
    console.log(`Filtered ${clips.length - filtered.length} clips`);

    return {
      props: {
        clips: filtered.map((clip) => ({
          id: clip.id,
          title: clip.title,
          creator: clip.creator_name,
          created: clip.created_at,
          duration: clip.duration,
        })),
      },
      revalidate: 1800, // revalidate after 30 minutes
    };
  } catch (error) {
    console.error("Failed to fetch clips", error);
    return {
      props: {
        clips: [],
      },
      revalidate: 60, // revalidate after 1 minute
    };
  }
};

const getTwitchEmbed = (clip: string, parents: string[]): string => {
  const url = new URL("https://clips.twitch.tv/embed");
  url.searchParams.set("clip", clip);
  parents.forEach((parent) => url.searchParams.append("parent", parent));
  url.searchParams.set("autoplay", "true");
  url.searchParams.set("muted", "false");
  url.searchParams.set("allowfullscreen", "false");
  url.searchParams.set("width", "100%");
  url.searchParams.set("height", "100%");
  return url.toString();
};

const ClipsPage: NextPage<InferGetStaticPropsType<typeof getStaticProps>> = ({
  clips,
}) => {
  const { query } = useRouter();
  const parents = useMemo(() => queryArray(query.parent), [query.parent]);

  // Once mounted, randomize the clips
  const [randomClips, setRandomClips] = useState<ClipData[]>([]);
  useEffect(() => {
    const shuffled = clips.slice();
    for (let i = shuffled.length - 1; i >= 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect, @eslint-react/set-state-in-effect -- Shuffling after hydration keeps the first render the same as the server's.
    setRandomClips(shuffled);
  }, [clips]);

  // Iterate through clips
  const [details, setDetails] = useState<"overlay" | "above">();
  const [idx, setIdx] = useState<number>(0);
  const clip = randomClips[idx];
  const increment = useCallback(() => {
    setIdx((idx) => (idx + 1) % clips.length);
    setDetails(undefined);
  }, [clips.length]);

  // As a fallback, set a timer for 150% of the duration of the clip
  const fallbackTimerRef = useRef<NodeJS.Timeout>(null);
  useEffect(() => {
    if (!clip) return;

    if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
    fallbackTimerRef.current = setTimeout(
      () => increment(),
      clip.duration * 1000 * 1.5,
    );
  }, [clip, increment]);

  // As soon as the clip loads, start a timer for when the clip ends
  // Also, after a short while, move the details above the clip
  const loadedTimerRef = useRef<NodeJS.Timeout>(null);
  const detailsTimerRef = useRef<NodeJS.Timeout>(null);
  const onLoad = useCallback(() => {
    if (!clip) return;

    // We can clear the fallback timer as the clip has loaded
    if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);

    if (loadedTimerRef.current) clearTimeout(loadedTimerRef.current);
    loadedTimerRef.current = setTimeout(
      () => increment(),
      clip.duration * 1000 + 2 * 1000, // Fudge factor of 2 seconds for clip loading
    );

    // After 1s overlay the clip details, and 10s later place them above the clip
    if (detailsTimerRef.current) clearTimeout(detailsTimerRef.current);
    detailsTimerRef.current = setTimeout(() => {
      setDetails("overlay");

      detailsTimerRef.current = setTimeout(() => {
        setDetails("above");
      }, 10000);
    }, 1000);
  }, [clip, increment]);

  // If the clip fails to load, show another after 2 seconds
  const errorTimerRef = useRef<NodeJS.Timeout>(null);
  const onError = useCallback(() => {
    // Clear any other timers
    if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
    if (loadedTimerRef.current) clearTimeout(loadedTimerRef.current);

    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => increment(), 2000);
  }, [increment]);

  // When we unmount, clear all timers
  useEffect(
    () => () => {
      if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
      if (loadedTimerRef.current) clearTimeout(loadedTimerRef.current);
      if (detailsTimerRef.current) clearTimeout(detailsTimerRef.current);
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    },
    [],
  );

  const [title, setTitle] = useState(() => {
    if (typeof query.title === "string") {
      return query.title.trim();
    }
    return "Be Right Back";
  });

  // Allow a title to be set by mods in chat, or skipping to the next clip
  useChat(
    useMemo(() => {
      const param = queryArray(query.channels);
      return param.length > 0 ? param : ["alveus", "AlveusGG"];
    }, [query.channels]),
    useCallback(
      (message: ChatMessage) => {
        const { text: raw, userInfo } = message;
        const [command] = raw.trim().toLowerCase().split(/\s+/);

        if (!userInfo.isMod && !userInfo.isBroadcaster) return;

        if (command === "!text") {
          setTitle(
            raw
              .trimStart()
              .slice(command.length + 1)
              .trim(),
          );
        }

        if (command === "!nextclip" || command === "!skipclip") {
          // Reset all the timers as we're moving to a new clip immediately
          if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
          if (loadedTimerRef.current) clearTimeout(loadedTimerRef.current);
          if (detailsTimerRef.current) clearTimeout(detailsTimerRef.current);
          if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
          increment();
        }
      },
      [increment],
    ),
  );

  return (
    <div className="flex h-screen w-full items-center justify-center p-20">
      {clip && (
        <div
          key={
            clip.id /* replace all elements (as opposed to reuse) when changing clips so things like transitions don't step on each other */
          }
          className={`flex aspect-video max-w-full items-center justify-center ${
            title ? "h-[calc(100%-6rem)]" : "h-full"
          }`}
        >
          <div className="relative flex aspect-video w-full items-center justify-center">
            <div className="absolute -inset-2 -z-10 rounded-xl bg-alveus-green shadow-lg" />

            <div className="absolute inset-x-0 bottom-full flex flex-col items-start gap-2 pb-4">
              <Transition show={!!title}>
                {/* data-[leave]:duration-0 to ensure the text doesn't disappear before the box */}
                <div className="self-center rounded-lg bg-black/25 px-4 py-2 text-white transition-opacity data-closed:opacity-0 data-enter:duration-700 data-leave:duration-0">
                  <p className="text-center text-3xl font-bold">{title}</p>
                </div>
              </Transition>

              <div
                // don't use Transition so that this element starts off mounted (but invisible) so that layout doesn't shift when it appears
                className={classes(
                  "flex items-center gap-2 rounded-lg bg-black/25 px-2 py-1 text-white transition-opacity duration-700",
                  details !== "above" && "opacity-0",
                )}
              >
                <p className="text-lg">{clip.title}</p>
                <div className="mt-0.5 h-0.5 w-2 rounded-xs bg-white" />
                <p>
                  {new Date(clip.created).toLocaleDateString(undefined, {
                    dateStyle: "long",
                  })}
                </p>
                <div className="mt-0.5 h-0.5 w-2 rounded-xs bg-white" />
                <p>Clipped by {clip.creator}</p>
              </div>
            </div>

            <Transition show={details === "overlay"}>
              <div className="absolute top-2 left-2 max-w-[calc(100%-1rem)] rounded-lg bg-black/25 px-4 py-2 text-white backdrop-blur-sm transition-opacity data-closed:opacity-0 data-enter:duration-700 data-leave:duration-300">
                <h1 className="text-5xl wrap-break-word">
                  {clip.title}
                  <span className="ml-1 text-4xl">
                    {" "}
                    (
                    {new Date(clip.created).toLocaleDateString(undefined, {
                      dateStyle: "long",
                    })}
                    )
                  </span>
                </h1>
                <p className="text-2xl">Clipped by {clip.creator}</p>
              </div>
            </Transition>

            <iframe
              src={getTwitchEmbed(clip.id, [
                window.location.hostname,
                ...parents,
              ])}
              onLoad={onLoad}
              onError={onError}
              className="size-full rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default ClipsPage;
