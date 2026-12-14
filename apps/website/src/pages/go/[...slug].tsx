import { waitUntil } from "@vercel/functions";
import type { GetServerSideProps } from "next";

import { prisma } from "@alveusgg/database";

import { callEndpoint } from "@/server/utils/queue";

import { getAnalyticsHeaders } from "@/utils/analytics-headers";

import type { TrackClickSchema } from "@/pages/api/short-links/track-click";

export const getServerSideProps: GetServerSideProps = async ({
  params,
  req,
}) => {
  const slug = params?.slug;
  const shortLink = Array.isArray(slug)
    ? await prisma.shortLinks.findUnique({
        where: { slug: slug.join("/") },
        select: { id: true, slug: true, link: true },
      })
    : null;

  if (!shortLink) {
    return { notFound: true };
  }

  waitUntil(
    callEndpoint<TrackClickSchema>("/api/short-links/track-click", {
      id: shortLink.id,
      slug: shortLink.slug,
      link: shortLink.link,
      headers: getAnalyticsHeaders(req.headers),
    }),
  );

  return { redirect: { destination: shortLink.link, permanent: false } };
};

export default function ShortLinkPage() {
  return null;
}
