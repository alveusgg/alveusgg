import type { ChatMessage } from "@twurple/chat";
import { type NextPage } from "next";
import Image, { type StaticImageData } from "next/image";
import { useRouter } from "next/router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { z } from "zod";

import { env } from "@/env";

import { queryArray } from "@/utils/array";
import { classes } from "@/utils/classes";
import { getToday } from "@/utils/datetime";

import useChat from "@/hooks/chat";
import useLocalStorage from "@/hooks/storage";

import Video from "@/components/content/Video";
import Crunch from "@/components/overlay/Crunch";
import Cycle, { type CycleItemProps } from "@/components/overlay/Cycle";
import Datetime from "@/components/overlay/Datetime";
import Event from "@/components/overlay/Event";
import Raid from "@/components/overlay/Raid";
import Rounds from "@/components/overlay/Rounds";
import Socials from "@/components/overlay/Socials";
import Subs from "@/components/overlay/Subs";
import Text from "@/components/overlay/Text";
import Timecode from "@/components/overlay/Timecode";
import Weather from "@/components/overlay/Weather";

import border2cam from "@/assets/stream/border-2cam.png";
import border3cam from "@/assets/stream/border-3cam.png";
import border4camChristmas from "@/assets/stream/border-4cam-christmas.png";
import border4cam from "@/assets/stream/border-4cam.png";
import border6camChristmas from "@/assets/stream/border-6cam-christmas.png";
import border6camHalloween from "@/assets/stream/border-6cam-halloween.png";
import border6camWolfWeek from "@/assets/stream/border-6cam-wolf-week.webm";
import border6cam from "@/assets/stream/border-6cam.png";
import borderPipChristmas from "@/assets/stream/border-pip-christmas.png";
import borderPip from "@/assets/stream/border-pip.png";

const cycleTime = 60;
const disclaimerText =
  "The rescued animals on screen are educational ambassadors, not pets!";

const layouts = [
  "fullscreen",
  "2cam",
  "3cam",
  "4cam",
  "6cam",
  "pipbl",
  "pipbr",
  "piptl",
  "piptr",
] as const;
type Layout = (typeof layouts)[number];
const isLayout = (layout: unknown): layout is Layout =>
  layouts.includes(layout as Layout);

const debug = [
  "bg-red",
  "bg-green",
  "bg-blue",
  "bg-yellow",
  "bg-pink",
  "bg-gray",
];

const themesMonthly = new Map(
  Object.entries({
    10: "halloween",
    12: "christmas",
  } as const),
);

const themesSchedule = [
  { start: "2026-10-18", end: "2026-10-25", theme: "wolf-week" },
] as const satisfies readonly { start: string; end: string; theme: string }[];

const themesSchema = z.literal([
  "default",
  ...themesMonthly.values(),
  ...themesSchedule.map(({ theme }) => theme),
]);

type StreamTheme = z.infer<typeof themesSchema>;

type StreamBorder = StaticImageData | typeof border6camWolfWeek;

interface Grid {
  grid: string;
  border?: Partial<Record<StreamTheme, StreamBorder>> & {
    default: StaticImageData;
    flip?: { x: boolean; y: boolean };
  };
  slots: [string, ...string[]];
}

const grid: Record<Layout, Grid> = {
  fullscreen: {
    grid: "grid-cols-1 grid-rows-1",
    slots: ["1 / 1 / span 1 / span 1"],
  },
  "2cam": {
    grid: "grid-cols-2 grid-rows-4",
    border: {
      default: border2cam,
    },
    slots: [
      "2 / 1 / span 2 / span 1", // left
      "2 / 2 / span 2 / span 1", // right
    ],
  },
  "3cam": {
    grid: "grid-cols-4 grid-rows-2",
    border: {
      default: border3cam,
    },
    slots: [
      "1 / 2 / span 1 / span 2", // top
      "2 / 1 / span 1 / span 2", // left
      "2 / 3 / span 1 / span 2", // right
    ],
  },
  "4cam": {
    grid: "grid-cols-2 grid-rows-2",
    border: {
      default: border4cam,
      christmas: border4camChristmas,
    },
    slots: [
      "1 / 1 / span 1 / span 1", // top-left
      "1 / 2 / span 1 / span 1", // top-right
      "2 / 1 / span 1 / span 1", // bottom-left
      "2 / 2 / span 1 / span 1", // bottom-right
    ],
  },
  "6cam": {
    grid: "grid-cols-3 grid-rows-3",
    border: {
      default: border6cam,
      christmas: border6camChristmas,
      halloween: border6camHalloween,
      "wolf-week": border6camWolfWeek,
    },
    slots: [
      "1 / 2 / span 2 / span 2", // top-right
      "1 / 1 / span 1 / span 1", // top-left
      "2 / 1 / span 1 / span 1", // middle-left
      "3 / 1 / span 1 / span 1", // bottom-left
      "3 / 2 / span 1 / span 1", // bottom-center
      "3 / 3 / span 1 / span 1", // bottom-right
    ],
  },
  pipbl: {
    grid: "grid-cols-3 grid-rows-3",
    border: {
      default: borderPip,
      christmas: borderPipChristmas,
    },
    slots: [
      "1 / 1 / span 3 / span 3", // full
      "3 / 1 / span 1 / span 1", // bottom-left
    ],
  },
  pipbr: {
    grid: "grid-cols-3 grid-rows-3",
    border: {
      default: borderPip,
      christmas: borderPipChristmas,
      flip: { x: true, y: false },
    },
    slots: [
      "1 / 1 / span 3 / span 3", // full
      "3 / 3 / span 1 / span 1", // bottom-right
    ],
  },
  piptl: {
    grid: "grid-cols-3 grid-rows-3",
    border: {
      default: borderPip,
      christmas: borderPipChristmas,
      flip: { x: false, y: true },
    },
    slots: [
      "1 / 1 / span 3 / span 3", // full
      "1 / 1 / span 1 / span 1", // top-left
    ],
  },
  piptr: {
    grid: "grid-cols-3 grid-rows-3",
    border: {
      default: borderPip,
      christmas: borderPipChristmas,
      flip: { x: true, y: true },
    },
    slots: [
      "1 / 1 / span 3 / span 3", // full
      "1 / 3 / span 1 / span 1", // top-right
    ],
  },
};

const OverlayText: React.FC<{
  disclaimer: boolean;
  text: string | undefined;
  layout: Layout;
}> = ({ disclaimer, text, layout }) => {
  const deconflictingPadding = classes(
    // Don't overlap socials info with text
    (layout === "fullscreen" ||
      layout === "pipbr" ||
      layout.startsWith("pipt")) &&
      "pl-80",
    // Don't overlap sub count with text
    (layout === "fullscreen" ||
      layout === "pipbl" ||
      layout.startsWith("pipt")) &&
      "pr-80",
  );

  if (!disclaimer && !text) {
    return null;
  }

  return (
    <div
      className={classes(
        "absolute inset-x-0 bottom-0",
        // Don't overlap PiP borders with text
        layout === "pipbl" && "left-1/3",
        layout === "pipbr" && "right-1/3",
      )}
    >
      {disclaimer && (
        <Text
          className={classes(
            "p-8 text-4xl",
            // When we have a fullscreen slot, center the text
            (layout === "fullscreen" || layout.startsWith("pip")) &&
              "pb-2 text-center",

            // Only add deconflicting padding when it is at the bottom
            !text && deconflictingPadding,
          )}
        >
          {disclaimerText}
        </Text>
      )}

      {text && (
        <Text
          className={classes(
            "bg-black/50 p-8 pt-6 text-center text-4xl backdrop-blur-md",
            deconflictingPadding,
          )}
        >
          {text}
        </Text>
      )}
    </div>
  );
};

const OverlayPage: NextPage = () => {
  // Allow the hide query parameter to hide components
  const { query } = useRouter();
  const layout = isLayout(query.layout) ? query.layout : "fullscreen";
  const hide = useMemo(() => new Set(queryArray(query.hide)), [query.hide]);

  const [disclaimer, setDisclaimer] = useLocalStorage(
    "stream/overlay:disclaimer",
    useMemo(() => z.boolean(), []),
    false,
  );
  const [text, setText] = useLocalStorage(
    "stream/overlay:text",
    useMemo(() => z.string(), []),
    "",
  );

  const [raid, setRaid] = useState(false);
  const raidEnded = useCallback(() => {
    setRaid(false);
  }, []);
  const raidPlaying = !hide.has("raid") && raid;

  const [crunch, setCrunch] = useState(false);
  const crunchEnded = useCallback(() => {
    setCrunch(false);
  }, []);

  // Add chat commands to toggle certain features
  const channels = useMemo(() => {
    const param = queryArray(query.channels);
    return param.length > 0 ? param : ["AlveusSanctuary", "AlveusGG"];
  }, [query.channels]);
  const users = useMemo(() => {
    return query.users
      ? queryArray(query.users).map((user) => user.toLowerCase().trim())
      : undefined;
  }, [query.users]);
  useChat(
    channels,
    useCallback(
      (message: ChatMessage) => {
        const { text: raw, userInfo } = message;
        const [command, arg] = raw.trim().toLowerCase().split(/\s+/);

        // Anyone can run the command to toggle the disclaimer
        if (command === "!disclaimer" || command === "!wolftext") {
          setDisclaimer((prev) => {
            if (arg === "on" || arg === "enable") return true;
            if (arg === "off" || arg === "disable") return false;
            return !prev;
          });
          return;
        }

        if (
          userInfo.isMod ||
          userInfo.isBroadcaster ||
          users?.includes(userInfo.userName.toLowerCase().trim())
        ) {
          // Mods (or trusted users) can run the command to refresh the overlay
          if (command === "!refresh" && arg === "overlay") {
            const url = new URL(window.location.href);
            url.searchParams.set("reload", Date.now().toString());
            window.location.href = url.toString();
            return;
          }

          // Mods (or trusted users) can run the command to set the text overlay
          if (command === "!text") {
            setText(
              raw
                .trimStart()
                .slice(command.length + 1)
                .trim(),
            );
            return;
          }

          // Mods (or trusted users) can run the command to toggle the raid video
          if (command === "!raidvideo" || command === "!raidvid") {
            setRaid(() => {
              if (arg === "off" || arg === "stop") return false;
              return true;
            });
            return;
          }

          // Mods (or trusted users) can run the command to toggle the crunch video
          if (command === "!crunchvideo" || command === "!crunchvid") {
            setCrunch(() => {
              if (arg === "off" || arg === "stop") return false;
              return true;
            });
            return;
          }
        }
      },
      [setDisclaimer, setText, users],
    ),
  );

  // Track the current date to switch borders to non-default themes
  const [date, setDate] = useState<string | null>(null);
  useEffect(() => {
    const updateDate = () => {
      setDate(getToday().toISODate());
    };

    updateDate();
    const interval = setInterval(updateDate, 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // Determine which border theme to use based on the current date and override
  const border = useMemo(() => {
    // Valid URL overrides take priority over the configured theme
    const schema = themesSchema.optional().catch(undefined);
    const theme =
      schema.parse(query.theme) ??
      schema.parse(env.NEXT_PUBLIC_STREAM_OVERLAY_THEME);

    // Every bordered layout must have a default theme, so short-circuit then
    if (theme === "default") return grid[layout].border?.default;

    // Select the highest priority border theme that the layout supports
    return [
      theme,
      date &&
        themesSchedule.find(({ start, end }) => date >= start && date < end)
          ?.theme,
      date && themesMonthly.get(date.slice(5, 7)),
      "default" as const,
    ]
      .map((theme) => theme && grid[layout].border?.[theme])
      .find((source) => !!source);
  }, [date, layout, query.theme]);

  // Request fullscreen when the page is clicked
  useEffect(() => {
    const fullscreen = () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {
          // Ignore errors
        });
      }
    };

    document.body.addEventListener("click", fullscreen);
    return () => {
      document.body.removeEventListener("click", fullscreen);
    };
  }, []);

  return (
    <div className="relative h-screen w-full overflow-clip">
      <div className="absolute inset-0 isolate">
        <div className={classes("absolute inset-0 grid", grid[layout].grid)}>
          {grid[layout].slots.map((slot, index) => (
            <div
              key={`${layout}-${slot}`}
              className={classes(
                "relative size-full",
                "debug" in query && debug[index % debug.length],
              )}
              style={{
                gridArea: slot,
              }}
            >
              {index === 0 && raidPlaying && (
                <Raid
                  onEnded={raidEnded}
                  className={classes(
                    "absolute inset-0",
                    // Hoist videos above the PiP border, but isolated below datetime etc.
                    layout.startsWith("pip") && "z-10",
                  )}
                />
              )}

              {index === 0 && !hide.has("crunch") && crunch && (
                <Crunch
                  onEnded={crunchEnded}
                  className={classes(
                    "absolute inset-0",
                    // Hoist videos above the PiP border, but isolated below datetime etc.
                    layout.startsWith("pip") && "z-10",
                  )}
                />
              )}

              {index === 0 && (
                <OverlayText
                  disclaimer={
                    !hide.has("disclaimer") && !raidPlaying && disclaimer
                  }
                  text={
                    (!hide.has("text") && !raidPlaying && text) || undefined
                  }
                  layout={layout}
                />
              )}

              {"debug" in query && (
                <p className="absolute top-1/2 left-1/2 -translate-1/2 transform font-mono text-4xl font-medium text-white text-stroke-2">
                  {index + 1}
                </p>
              )}
            </div>
          ))}
        </div>

        {!hide.has("border") && border && (
          <div
            aria-hidden="true"
            className={classes(
              "pointer-events-none absolute inset-0 select-none",
              grid[layout].border?.flip?.x && "-scale-x-100",
              grid[layout].border?.flip?.y && "-scale-y-100",
              "debug" in query && "opacity-75",
            )}
          >
            {"sources" in border ? (
              <Video
                sources={border.sources}
                poster={border.poster}
                className="size-full object-fill"
                width={2560}
                height={1440}
                autoPlay
                loop
                muted
                playsInline
                disablePictureInPicture
              />
            ) : (
              <Image src={border} alt="" fill priority />
            )}
          </div>
        )}
      </div>

      {!hide.has("rounds") && <Rounds channels={channels} users={users} />}

      {!hide.has("datetime") && (
        <Datetime className="absolute top-2 right-2 text-right">
          {!hide.has("weather") && <Weather />}
        </Datetime>
      )}

      <Cycle
        items={useMemo(
          () =>
            [
              !hide.has("socials") && {
                key: "socials",
                // Cycle every third of the total cycle time, so that we're always back on the logo when this shows
                render: (props: CycleItemProps) => (
                  <Socials interval={cycleTime / 3} {...props} />
                ),
              },
              !hide.has("event") && {
                key: "event",
                render: (props: CycleItemProps) => <Event {...props} />,
              },
            ].filter((x) => !!x),
          [hide],
        )}
        interval={cycleTime}
        className="absolute bottom-2 left-2"
      />

      <Cycle
        items={useMemo(
          () =>
            [
              !hide.has("disclaimer") &&
                !disclaimer && {
                  key: "disclaimer",
                  render: ({ className, ref }: CycleItemProps) => (
                    <Text
                      className={classes("text-xl text-stroke", className)}
                      ref={ref}
                    >
                      {disclaimerText}
                    </Text>
                  ),
                },
              !hide.has("subs") && {
                key: "subs",
                render: (props: CycleItemProps) => <Subs {...props} />,
              },
            ].filter((x) => !!x),
          [hide, disclaimer],
        )}
        interval={cycleTime / 2}
        className="absolute right-2 bottom-2 text-right"
      />

      {!hide.has("timecode") && (
        <Timecode className="absolute right-0 bottom-0" />
      )}
    </div>
  );
};

export default OverlayPage;
