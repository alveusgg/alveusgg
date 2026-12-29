import { Field, Label, Switch } from "@headlessui/react";
import type { InferGetStaticPropsType, NextPage } from "next";
import { useSession } from "next-auth/react";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";

import { getYouTubeChannelByHandle } from "@/server/db/youtube-channels";

import cameras, { type Camera } from "@/data/tech/cameras";
import { channels } from "@/data/twitch";

import { classes } from "@/utils/classes";
import { typeSafeObjectKeys } from "@/utils/helpers";

import useLocalStorage from "@/hooks/storage";
import useSubscriberAccess from "@/hooks/subscription";

import Consent from "@/components/Consent";
import Heading from "@/components/content/Heading";
import Link from "@/components/content/Link";
import Meta from "@/components/content/Meta";
import Section from "@/components/content/Section";
import Select from "@/components/content/Select";
import Twitch, { TwitchChat } from "@/components/content/Twitch";
import { YouTubeEmbed } from "@/components/content/YouTube";
import { CamListDropdown, CamListFull } from "@/components/ptz/CamList";
import PresetList from "@/components/ptz/PresetList";
import ProvideAuth from "@/components/shared/LoginWithExtraScopes";
import ActionButton from "@/components/shared/actions/ActionButton";
import RunCommandButton from "@/components/shared/actions/RunCommandButton";

import IconCheck from "@/icons/IconCheck";
import IconLoading from "@/icons/IconLoading";
import IconVideoCamera from "@/icons/IconVideoCamera";
import IconX from "@/icons/IconX";

import leafLeftImage1 from "@/assets/floral/leaf-left-1.png";
import leafLeftImage3 from "@/assets/floral/leaf-left-3.png";
import leafRightImage2 from "@/assets/floral/leaf-right-2.png";

const sidebarClamp = (val: number) =>
  Math.min(Math.max(val, 400), window.innerWidth / 2);

const sidebarDefault = () =>
  typeof window !== "undefined" ? sidebarClamp(window.innerWidth / 3) : -1;

const getPositionIcon = (position: number) => {
  const PositionIcon = ({ className }: { className?: string }) => (
    <div
      className={classes(
        "box-content flex items-center justify-center rounded-sm border-2 border-current p-0.5 font-mono text-sm",
        className,
      )}
    >
      {position}
    </div>
  );
  return PositionIcon;
};

export const getStaticProps = async () => {
  const channel = await getYouTubeChannelByHandle("alveus");

  return {
    props: { youTubeChannelId: channel?.channelId ?? null },
    revalidate: 3600,
  };
};

const AboutTechPresetsPage: NextPage<
  InferGetStaticPropsType<typeof getStaticProps>
> = ({ youTubeChannelId }) => {
  const { data: session } = useSession();
  const { subscription } = useSubscriberAccess();

  // Allow the camera UI to be focused with other page UI hidden
  const [focused, setFocused] = useLocalStorage(
    "presets:focused",
    useMemo(() => z.boolean(), []),
    false,
  );
  const zen = subscription.isSuccess && subscription.data && focused;
  useEffect(() => {
    if (zen) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [zen]);

  const [selectedCamera, setSelectedCamera] = useState<Camera>(
    () => typeSafeObjectKeys(cameras)[0]!,
  );
  const [selectedPosition, setSelectedPosition] = useState<number>();

  // Allow the sidebar to be resized with a draggable handle
  const [sidebar, setSidebar] = useLocalStorage(
    "presets:sidebar",
    useMemo(
      () =>
        z.number().transform((val) => (val === -1 ? -1 : sidebarClamp(val))),
      [],
    ),
    sidebarDefault(),
  );
  const sidebarDragRef = useRef(false);
  const sidebarContainerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!sidebarDragRef.current) return;

      const container = sidebarContainerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      setSidebar(sidebarClamp(rect.right - e.clientX));
    };

    const handleMouseUp = () => {
      sidebarDragRef.current = false;
      window.document.documentElement.style.cursor = "";
      window.document.body.style.pointerEvents = "";
    };

    const handleResize = () => {
      setSidebar((prev) => (prev === -1 ? -1 : sidebarClamp(prev)));
    };
    handleResize();

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("resize", handleResize);
    };
  }, [setSidebar]);

  // Allow the stream player to be switched to YouTube instead of Twitch
  const [embed, setEmbed] = useLocalStorage(
    "presets:embed",
    useMemo(() => z.enum(["twitch", "youtube"]), []),
    "twitch",
  );

  const split = subscription.isSuccess && subscription.data && sidebar !== -1;

  return (
    <>
      <Meta
        title="Camera Presets at Alveus"
        description="Control the cameras on the Alveus Sanctuary livestream by loading preset positions. Preview all the available camera presets and run chat commands directly from this page to change the camera views."
      />

      {/* Nav background */}
      <div className="-mt-40 hidden h-40 bg-alveus-green-900 lg:block" />

      <div className="relative">
        <Image
          src={leafLeftImage1}
          alt=""
          className="pointer-events-none absolute -top-8 right-0 z-10 hidden h-full max-h-80 w-auto -scale-x-100 drop-shadow-md select-none lg:block"
        />

        <Section dark className="py-24">
          <div className="w-full lg:w-3/5">
            <Heading level={1}>Camera Presets at Alveus</Heading>
            <p className="text-lg text-balance">
              Control the cameras on the livestream by loading preset positions
              for the cameras if you&apos;re subscribed to{" "}
              <Link href="/live/twitch" external dark>
                Alveus Sanctuary on Twitch
              </Link>
              .
            </p>
          </div>
        </Section>
      </div>

      {/* Grow the last section to cover the page */}
      <div
        className={classes(
          "flex bg-alveus-green py-4",
          zen ? "fixed inset-0 z-100 h-screen" : "relative lg:h-screen",
        )}
      >
        <Section
          className={classes(
            "@container z-10 grow py-0 pt-4",
            split && "rounded-r-xl",
          )}
          containerClassName="h-full flex flex-col"
        >
          {!zen && (
            <Image
              src={leafLeftImage3}
              alt=""
              className="pointer-events-none absolute right-0 -bottom-24 z-10 hidden h-auto w-1/2 max-w-48 -scale-x-100 drop-shadow-md select-none lg:block"
            />
          )}

          <div className="scrollbar-none flex h-full max-h-full flex-col overflow-x-hidden overflow-y-auto">
            <div className="grid grid-cols-1 gap-x-8 gap-y-4 @3xl:grid-cols-5">
              {!zen && (
                <div className="grid w-full grid-cols-1 gap-2 @3xl:col-span-3">
                  <p>
                    If you&apos;re subscribed, you can run these commands
                    directly from this page by clicking the{" "}
                    <span className="font-semibold text-alveus-green">
                      Run command{" "}
                      <IconVideoCamera className="mb-0.5 inline-block size-4" />
                    </span>{" "}
                    button in each preset card. This will automatically send the
                    command to the{" "}
                    <Link
                      href={`https://twitch.tv/${channels.alveusgg.username}`}
                      external
                    >
                      {channels.alveusgg.username} Twitch chat
                    </Link>{" "}
                    as if you had typed it in the chat yourself.
                  </p>

                  <p className="hidden lg:block">
                    Next to each camera in the menu you&apos;ll also find a{" "}
                    <span className="font-semibold text-alveus-green">
                      Run swap command{" "}
                      <IconVideoCamera className="mb-0.5 inline-block size-4" />
                    </span>{" "}
                    button if the camera is in the same enclosure as the
                    currently selected camera. If you&apos;re subscribed, this
                    lets you swap which of the two cameras is shown &mdash; you
                    can only swap to a camera if the enclosure is already on
                    stream. Ask a moderator in chat if you wish for a new
                    enclosure to be swapped in.
                  </p>

                  <p>
                    Make sure to enable the embedded stream player, or have the{" "}
                    <Link href="/live/twitch" external>
                      livestream
                    </Link>{" "}
                    open in another tab, to see the cameras change as you load
                    presets
                    <span className="hidden lg:inline">
                      {" "}
                      and swap which cameras are on stream
                    </span>
                    .
                  </p>
                </div>
              )}

              <div
                className={classes(
                  "grid w-full grid-cols-1 gap-x-8 gap-y-2",
                  zen ? "col-span-full @3xl:grid-cols-2" : "@3xl:col-span-2",
                )}
              >
                <ProvideAuth scopeGroup="chat" className="mb-4" />

                {!subscription.isPaused && (
                  <div
                    className={classes(
                      "mb-auto flex items-center justify-between rounded-xl p-3 text-lg text-alveus-tan",
                      subscription.isSuccess &&
                        (subscription.data ? "bg-alveus-green" : "bg-red"),
                      subscription.isLoading && "bg-twitch",
                      subscription.isError && "bg-red",
                    )}
                  >
                    <p>
                      {subscription.isSuccess &&
                        (subscription.data
                          ? `@${session?.user?.name} is subscribed at Tier ${subscription.data.tier.replace(/0+$/, "")}`
                          : `@${session?.user?.name} is not subscribed`)}

                      {subscription.isLoading &&
                        "Checking subscription status..."}
                      {subscription.isError &&
                        "Failed to check subscription status"}
                    </p>

                    {subscription.isSuccess &&
                      (subscription.data ? (
                        <IconCheck className="size-6" />
                      ) : (
                        <IconX className="size-6" />
                      ))}

                    {subscription.isLoading && (
                      <IconLoading className="size-6 animate-spin" />
                    )}
                    {subscription.isError && <IconX className="size-6" />}
                  </div>
                )}

                {subscription.isSuccess && subscription.data && (
                  <>
                    {/* Use a viewport media query, not a container media query, as we don't want the focused + sidebar layouts available on mobile */}
                    <div
                      className={classes(
                        zen
                          ? "order-first row-span-2 grid grid-rows-subgrid"
                          : "hidden lg:contents",
                      )}
                    >
                      <Field className="flex flex-wrap items-center justify-between gap-2">
                        <Label className="flex grow cursor-pointer flex-col leading-tight">
                          <span>Enable embedded stream player sidebar</span>
                          <span className="text-sm text-alveus-green-400 italic">
                            (includes the {channels.alveusgg.username} Twitch
                            chat for commands)
                          </span>
                        </Label>

                        <Select
                          options={{
                            hidden: "Hidden",
                            twitch: "Twitch",
                            youtube: "YouTube",
                          }}
                          value={sidebar === -1 ? "hidden" : embed}
                          onChange={(val) => {
                            if (val === "hidden") {
                              setSidebar(-1);
                            } else {
                              setEmbed(val);
                              if (sidebar === -1) {
                                setSidebar(sidebarDefault());
                              }
                            }
                          }}
                          label={
                            <span className="sr-only">
                              Sidebar stream source
                            </span>
                          }
                          align="right"
                          className="shrink-0"
                        />
                      </Field>

                      <Field className="flex flex-wrap items-center justify-between gap-2">
                        <Label className="flex grow cursor-pointer flex-col leading-tight">
                          <span>Enable zen control mode</span>
                          <span className="text-sm text-alveus-green-400 italic">
                            (hides all other page UI elements)
                          </span>
                        </Label>

                        <Switch
                          checked={focused}
                          onChange={setFocused}
                          className="group inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-alveus-green-300 transition-colors data-checked:bg-alveus-green"
                        >
                          <span className="size-4 translate-x-1 rounded-full bg-alveus-tan transition-transform group-data-checked:translate-x-6" />
                        </Switch>
                      </Field>
                    </div>

                    <Field className="flex flex-wrap items-center justify-between gap-2">
                      <Label className="flex flex-col leading-tight">
                        <span>Swap camera positions on stream</span>
                        <span className="text-sm text-alveus-green-400 italic">
                          (select two grid positions to swap them)
                        </span>
                      </Label>

                      <div className="flex">
                        {Array.from({ length: 6 }).map((_, i) =>
                          !selectedPosition || selectedPosition === i + 1 ? (
                            <ActionButton
                              // eslint-disable-next-line @eslint-react/no-array-index-key -- The six preset slots have fixed positional identities.
                              key={i}
                              onClick={() =>
                                setSelectedPosition(
                                  selectedPosition === i + 1
                                    ? undefined
                                    : i + 1,
                                )
                              }
                              icon={getPositionIcon(i + 1)}
                              tooltip={{
                                content:
                                  selectedPosition === i + 1
                                    ? "Cancel position swap"
                                    : `Swap position ${i + 1} with another`,
                              }}
                            />
                          ) : (
                            <RunCommandButton
                              // eslint-disable-next-line @eslint-react/no-array-index-key -- The six preset slots have fixed positional identities.
                              key={i}
                              command="swap"
                              args={[
                                selectedPosition.toString(),
                                (i + 1).toString(),
                              ]}
                              tooltip={{
                                text: `Run swap command for positions ${selectedPosition} and ${i + 1}`,
                              }}
                              icon={getPositionIcon(i + 1)}
                              onClick={() => setSelectedPosition(undefined)}
                              className="text-highlight hover:text-black"
                            />
                          ),
                        )}
                      </div>
                    </Field>
                  </>
                )}
              </div>
            </div>

            <div className="mt-6 grid min-h-0 shrink grow grid-cols-1 items-start gap-6 @3xl:grid-cols-3 @5xl:grid-cols-4">
              {/* Camera List */}
              <div className="col-span-1 space-y-2 @3xl:sticky @3xl:top-0 @3xl:flex @3xl:max-h-full @3xl:min-h-0 @3xl:flex-col">
                {/* Mobile: Dropdown */}
                <div className="mb-2 block @3xl:hidden">
                  <CamListDropdown
                    camera={selectedCamera}
                    onChange={setSelectedCamera}
                  />
                </div>

                {/* Desktop: Button List */}
                <div className="relative hidden @3xl:contents">
                  <Image
                    src={leafRightImage2}
                    alt=""
                    className="pointer-events-none absolute top-0 right-0 -z-10 h-96 max-h-full w-auto drop-shadow-md select-none"
                  />

                  <CamListFull
                    camera={selectedCamera}
                    onChange={setSelectedCamera}
                  />
                </div>
              </div>

              {/* Preset List */}
              <div className="col-span-1 flex max-h-full min-h-64 flex-col @3xl:sticky @3xl:top-0 @3xl:col-span-2 @5xl:col-span-3">
                {selectedCamera && (
                  <PresetList
                    camera={selectedCamera}
                    zoom={subscription.isSuccess && !!subscription.data}
                  />
                )}
              </div>
            </div>
          </div>
        </Section>

        {split && (
          <div className="flex" ref={sidebarContainerRef}>
            <div
              className="group flex cursor-ew-resize items-center justify-center px-2 py-4 select-none"
              onMouseDown={() => {
                sidebarDragRef.current = true;
                window.document.documentElement.style.cursor = "ew-resize";
                window.document.body.style.pointerEvents = "none";
              }}
            >
              <div className="h-1/3 max-h-full w-1 rounded-sm bg-alveus-green-200 transition-colors group-hover:bg-alveus-green-400 group-active:bg-alveus-green-400" />
            </div>
            <div
              className="flex flex-col overflow-hidden rounded-l-xl bg-alveus-green-900 text-alveus-tan"
              style={{ width: sidebar }}
            >
              {embed === "twitch" && (
                <Consent
                  item="stream player"
                  consent="twitch"
                  className="aspect-video"
                >
                  <Twitch channel="alveus" />
                </Consent>
              )}
              {embed === "youtube" && youTubeChannelId && (
                <Consent
                  item="stream player"
                  consent="youtube"
                  className="aspect-video data-consent:items-stretch"
                >
                  <YouTubeEmbed
                    videoId="live_stream"
                    videoParams={{
                      channel: youTubeChannelId,
                      autoplay: "1",
                    }}
                  />
                </Consent>
              )}
              <Consent item="stream chat" consent="twitch" className="grow">
                <TwitchChat channel="alveusgg" dark />
              </Consent>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default AboutTechPresetsPage;
