import { waitUntil } from "@vercel/functions";
import type { GetServerSideProps } from "next";

import { prisma } from "@alveusgg/database";

import { enqueue } from "@/server/utils/queue";

import { getAnalyticsHeaders } from "@/utils/analytics-headers";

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
    enqueue("trackShortLinkClick", {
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
