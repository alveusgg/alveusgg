/* eslint-disable @next/next/no-location-assign-relative-destination -- notification links are almost always external */
import { DateTime } from "luxon";
import type {
  GetStaticPropsContext,
  InferGetStaticPropsType,
  NextPage,
} from "next";
import { useEffect, useState } from "react";

import { getNotificationById } from "@/server/db/notifications";

import { formatDateTime } from "@/utils/datetime";
import {
  checkUserAgentIsInstalledAsPWA,
  getNotificationVod,
} from "@/utils/notifications";

import Button from "@/components/content/Button";
import Heading from "@/components/content/Heading";
import Meta from "@/components/content/Meta";
import Section from "@/components/content/Section";
import { NotificationIcon } from "@/components/notifications/NotificationIcon";

import IconArrowRight from "@/icons/IconArrowRight";

export async function getStaticProps({ params }: GetStaticPropsContext) {
  const notificationId = String(params?.notificationId || "");
  if (notificationId === "") return { notFound: true };

  const notification = await getNotificationById(notificationId);
  if (!notification) return { notFound: true };

  return {
    props: {
      notification,
    },
  };
}

export async function getStaticPaths() {
  return {
    paths: [], // Do we want to prerender some posts?
    fallback: "blocking",
  };
}

const NotificationPage: NextPage<
  InferGetStaticPropsType<typeof getStaticProps>
> = ({ notification }) => {
  const link = getNotificationVod(notification) || notification.linkUrl;

  // The page HTML is cached, so the relative time is worked out in the browser
  const [relativeTime, setRelativeTime] = useState<string | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect, @eslint-react/set-state-in-effect -- The relative time depends on when the page is viewed, not when it was cached.
    setRelativeTime(
      DateTime.fromJSDate(notification.createdAt).toRelative({
        locale: "en-US",
      }),
    );
  }, [notification.createdAt]);

  useEffect(() => {
    if (link) {
      // If we're in an iOS PWA, try to break out of it with custom URL schemes
      if (checkUserAgentIsInstalledAsPWA()) {
        // Special handling for Twitch links in PWA
        const twitch = link.match(
          /^(?:https?:)?\/\/(?:www\.)?twitch\.tv\/(videos\/)?(.+)$/i,
        );
        if (twitch) {
          window.location.href = `twitch://${twitch[1] ? "video" : "stream"}/${twitch[2]}`;
          return;
        }

        // Send http(s) links, or links with no scheme, through x-safari-http(s)
        if (/^https?:\/\//i.test(link) || /^(?!.+:\/\/)/i.test(link)) {
          window.location.href = `x-safari-${link.replace(/^(?!https?:\/\/)/i, "https://")}`;
          return;
        }
      }

      window.location.href = link;
    }
  }, [link]);

  return (
    <>
      <Meta
        title={[notification.title, "Notification"].filter(Boolean).join(" | ")}
        description={notification.message}
      />

      {/* Nav background */}
      <div className="-mt-40 hidden h-40 bg-alveus-green-900 lg:block" />

      <Section dark className="py-8">
        <Heading className="flex items-center justify-center gap-4">
          {notification.title || "Notification"}
          <NotificationIcon notification={notification} />
        </Heading>
      </Section>

      {/* Grow the last section to cover the page */}
      <Section
        className="flex grow"
        containerClassName="flex flex-col items-center my-auto gap-4"
      >
        <Button href={link || "/updates"} className="flex items-center gap-2">
          {link?.toLowerCase().replace(/^(https?:)?\/\/(www\.)?/, "") ||
            "See Updates"}
          <IconArrowRight />
        </Button>

        <div className="flex items-center gap-2 opacity-70">
          {!!notification.message && (
            <>
              <p>{notification.message}</p>
              <div className="mt-0.5 size-1.5 rounded-full bg-alveus-green-800" />
            </>
          )}

          <time
            dateTime={notification.createdAt.toISOString()}
            title={formatDateTime(notification.createdAt)}
          >
            {relativeTime ?? formatDateTime(notification.createdAt)}
          </time>
        </div>
      </Section>
    </>
  );
};

export default NotificationPage;
