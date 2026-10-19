import { resolve } from "node:path";

import type { NextConfig } from "next";
import {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
} from "next/constants";
import type { RemotePattern } from "next/dist/shared/lib/image-config";

import ambassadors from "@alveusgg/data/build/ambassadors/core";
import animalQuest from "@alveusgg/data/build/animal-quest";

import murals from "@/data/murals";
import socials from "@/data/socials";
import { channels, isChannelWithCalendarEvents } from "@/data/twitch";

import { typeSafeObjectEntries, typeSafeObjectKeys } from "@/utils/helpers";
import { camelToKebab, sentenceToKebab } from "@/utils/string-case";

import "@/env/index.js";

import { pruneVideoCache } from "./build-scripts/prune-video-cache";
import { traceServerSourceMaps } from "./build-scripts/trace-server-source-maps";
import { warmSuperjsonPlugin } from "./build-scripts/warm-superjson";

const VIDEO_LOADER = resolve(
  import.meta.dirname,
  "build-scripts/video-loader.ts",
);

function urlOriginAsRemotePattern(url: string): RemotePattern {
  const parsed = new URL(url);
  return {
    protocol: parsed.protocol === "http:" ? "http" : "https",
    hostname: parsed.hostname,
    port: parsed.port,
  };
}

const s3Pattern = urlOriginAsRemotePattern(
  process.env.FILE_STORAGE_CDN_URL ||
    process.env.FILE_STORAGE_ENDPOINT ||
    "https://localhost",
);

const config: NextConfig = {
  reactStrictMode: true,
  images: {
    // limits the quality levels to limit cache variations for image optimization:
    qualities: [50, 75, 90, 100],
    // we don't expect images to change often:
    // - yt thumbnails might change, but it's not that important
    // - assets should use cache busting for updates
    // - show and tell uploads should be practically static
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days
    remotePatterns: [
      // Twitch CDN (profile images etc.)
      {
        protocol: "https",
        hostname: "static-cdn.jtvnw.net",
      },
      // YouTube Thumbnails
      {
        protocol: "https",
        hostname: "img.youtube.com",
      },
      {
        protocol: "https",
        hostname: "i.ytimg.com",
      },
      // Streamable Thumbnails
      {
        protocol: "https",
        hostname: "cdn-cf-east.streamable.com",
      },
      // Cloudflare Stream Thumbnails
      {
        protocol: "https",
        hostname: "customer-*.cloudflarestream.com",
      },
      // Imgur (stream schedule)
      {
        protocol: "https",
        hostname: "i.imgur.com",
      },
      // Candid
      {
        protocol: "https",
        hostname: "widgets.candid.org",
      },
      // Original Website
      {
        protocol: "https",
        hostname: "www.alveussanctuary.org",
      },
      // S3 - Regular Streams
      {
        protocol: "https",
        hostname: "files.alveus.site",
      },
      // S3 - File Storage
      s3Pattern,
    ],
    // Allow localhost requests if the S3 pattern requires it
    dangerouslyAllowLocalIP: s3Pattern.hostname === "localhost",
    // Allow SVGs to be proxied through Next.js
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    // Render images in the browser if accessed directly
    contentDispositionType: "inline",
  },
  redirects: async () => [
    // Redirect progressive web app view to home page
    {
      source: "/homescreen",
      destination: "/",
      permanent: false,
    },
    // Renaming redirects
    {
      source: "/ambassadors/smokey-oak-millipede",
      destination: "/ambassadors/hank-mr-mctrain",
      permanent: false,
    },
    {
      source: "/ambassadors/madagascar-hissing-cockroach",
      destination: "/ambassadors/barbara-baked-bean",
      permanent: false,
    },
    {
      source: "/ambassadors/zebra-isopods",
      destination: "/ambassadors/marty",
      permanent: false,
    },
    {
      source: "/ambassadors/rubber-ducky-isopods",
      destination: "/ambassadors/ducky",
      permanent: false,
    },
    // WordPress route redirects
    {
      source: "/about-alveus",
      destination: "/about",
      permanent: true,
    },
    {
      source: "/about/alveus",
      destination: "/about",
      permanent: true,
    },
    {
      source: "/about-maya",
      destination: "/about/team#maya",
      permanent: true,
    },
    {
      source: "/about/maya",
      destination: "/about/team#maya",
      permanent: true,
    },
    {
      source: "/advisory-board",
      destination: "/about/team#advisory-board",
      permanent: true,
    },
    {
      source: "/board-of-directors",
      destination: "/about/team#board-of-directors",
      permanent: true,
    },
    {
      source: "/staff",
      destination: "/about/team#staff",
      permanent: true,
    },
    {
      source: "/about/staff",
      destination: "/about/team#staff",
      permanent: true,
    },
    {
      source: "/team",
      destination: "/about/team",
      permanent: true,
    },
    {
      source: "/about/advisory-board",
      destination: "/about/team#advisory-board",
      permanent: true,
    },
    {
      source: "/about/board-of-directors",
      destination: "/about/team#board-of-directors",
      permanent: true,
    },
    {
      source: "/alveus-annual-report",
      destination: "/about/annual-reports",
      permanent: true,
    },
    // Internal redirects
    {
      source: "/security.txt",
      destination: "/.well-known/security.txt",
      permanent: true,
    },
    {
      source: "/collabs",
      destination: "/collaborations",
      permanent: true,
    },
    {
      source: "/contact",
      destination: "/contact-us",
      permanent: true,
    },
    {
      source: "/grants",
      destination: "/donate/grants",
      permanent: true,
    },
    {
      source: "/annual-reports/:path*",
      destination: "/about/annual-reports/:path*",
      permanent: true,
    },
    {
      source: "/reports/:path*",
      destination: "/about/annual-reports/:path*",
      permanent: true,
    },
    {
      source: "/orgs",
      destination: "/about/orgs",
      permanent: true,
    },
    {
      source: "/events",
      destination: "/about/events",
      permanent: true,
    },
    {
      source: "/tech",
      destination: "/about/tech",
      permanent: true,
    },
    {
      source: "/commands",
      destination: "/about/tech/commands",
      permanent: true,
    },
    {
      source: "/presets",
      destination: "/about/tech/presets",
      permanent: true,
    },
    {
      source: "/vote",
      destination: "/voters-guide",
      permanent: true,
    },
    {
      source: "/give-an-hour",
      destination: "/show-and-tell/give-an-hour",
      permanent: true,
    },
    {
      source: "/schedule",
      destination: "/updates",
      permanent: true,
    },
    {
      source: "/calendar",
      destination: "/updates",
      permanent: true,
    },
    {
      source: "/research",
      destination: "/institute",
      permanent: true,
    },
    {
      source: "/recovery",
      destination: "/institute",
      permanent: true,
    },
    {
      source: "/wolf",
      destination: "/institute",
      permanent: false,
    },
    {
      source: "/pixel(s)?",
      // Send the short URL to the most recent mural (for incoming donations)
      destination: `/institute/pixels/${typeSafeObjectKeys(murals).at(-1)}`,
      permanent: false,
    },
    {
      source: "/institute/pixels",
      // Send the /institute/pixels URL to the original mural
      destination: `/institute/pixels/${typeSafeObjectKeys(murals).at(0)}`,
      permanent: true,
    },
    {
      source: "/aq/:path*",
      destination: "/animal-quest/:path*",
      permanent: false,
    },
    ...typeSafeObjectKeys(ambassadors)
      .map((key) => camelToKebab(key))
      .map((slug) => ({
        source: `/${slug}`,
        destination: `/ambassadors/${slug}`,
        permanent: false,
      })),
    ...animalQuest
      .map((episode) => ({
        slug: sentenceToKebab(episode.edition),
        episode: episode.episode,
      }))
      .flatMap(({ slug, episode }) => [
        {
          source: `/animal-quest/${episode}`,
          destination: `/animal-quest/${slug}`,
          permanent: false,
        },
        {
          source: `/animal-quest/episode-${episode}`,
          destination: `/animal-quest/${slug}`,
          permanent: false,
        },
      ]),
    {
      source: "/animal-quest/cow-edition",
      destination: "/animal-quest/beef-edition",
      permanent: false,
    },
    {
      source: "/found-animal",
      destination: "/help/found-animal",
      permanent: false,
    },
    {
      source: "/neglect",
      destination: "/help/report-neglect-surrender",
      permanent: false,
    },
    {
      source: "/surrender",
      destination: "/help/report-neglect-surrender",
      permanent: false,
    },
    {
      source: "/report-neglect",
      destination: "/help/report-neglect-surrender",
      permanent: false,
    },
    {
      source: "/neglect-surrender",
      destination: "/help/report-neglect-surrender",
      permanent: false,
    },
    {
      source: "/surrender-neglect",
      destination: "/help/report-neglect-surrender",
      permanent: false,
    },
    {
      source: "/trees",
      destination: "/about/events/donor-trees",
      permanent: false,
    },
    {
      source: "/donor-trees",
      destination: "/about/events/donor-trees",
      permanent: false,
    },
    {
      source: "/leafers",
      destination: "/about/events/donor-trees",
      permanent: false,
    },
    {
      source: "/land-acknowledgment",
      destination: "/about/land-acknowledgment",
      permanent: false,
    },
    {
      source: "/land-acknowledgement",
      destination: "/about/land-acknowledgment",
      permanent: false,
    },
    {
      source: "/about/land-acknowledgement",
      destination: "/about/land-acknowledgment",
      permanent: false,
    },
    // External redirects
    {
      source: "/merch",
      destination: "https://shop.alveussanctuary.org",
      permanent: true,
    },
    {
      source: "/merch-store",
      destination: "https://shop.alveussanctuary.org",
      permanent: true,
    },
    {
      source: "/shop",
      destination: "https://shop.alveussanctuary.org",
      permanent: true,
    },
    {
      source: "/store",
      destination: "https://shop.alveussanctuary.org",
      permanent: true,
    },
    {
      source: "/apparel",
      destination: "https://shop.alveussanctuary.org",
      permanent: true,
    },
    {
      source: "/amazon",
      destination: "https://www.amazon.com/hz/wishlist/ls/ZM472JRT5QXG",
      permanent: false,
    },
    {
      source: "/po-box",
      destination: "/wishlist#po-box",
      permanent: true,
    },
    {
      source: "/plushies",
      destination: "https://youtooz.com/collections/alveus",
      permanent: true,
    },
    {
      source: "/plushie",
      destination: "https://youtooz.com/collections/alveus",
      permanent: true,
    },
    {
      source: "/plushy",
      destination: "https://youtooz.com/collections/alveus",
      permanent: true,
    },
    {
      source: "/census/:path*",
      destination: "https://census.alveussanctuary.org/:path*",
      permanent: true,
    },
    {
      source: "/paypal",
      destination:
        "https://www.paypal.com/donate/?hosted_button_id=9HMGFKWST8XD4",
      permanent: true,
    },
    {
      source: "/donate/paypal",
      destination:
        "https://www.paypal.com/donate/?hosted_button_id=9HMGFKWST8XD4",
      permanent: true,
    },
    {
      source: "/giving-block",
      destination: "https://thegivingblock.com/donate/alveus-sanctuary/",
      permanent: true,
    },
    {
      source: "/donate/giving-block",
      destination: "https://thegivingblock.com/donate/alveus-sanctuary/",
      permanent: true,
    },
    {
      source: "/twitch-charity",
      destination: "https://www.twitch.tv/charity/alveus",
      permanent: true,
    },
    {
      source: "/donate/twitch-charity",
      destination: "https://www.twitch.tv/charity/alveus",
      permanent: true,
    },
    {
      source: "/donate/twitch",
      destination: "https://www.twitch.tv/charity/alveus",
      permanent: true,
    },
    {
      source: "/donate/direct",
      destination: "https://alveussanctuary.app.neoncrm.com/forms/donate",
      permanent: true,
    },
    {
      source: "/donate/manage",
      destination: "https://alveussanctuary.app.neoncrm.com",
      permanent: true,
    },
    {
      source: "/github",
      destination: "https://github.com/alveusgg",
      permanent: true,
    },
    {
      source: "/socials",
      destination: "https://bio.link/alveussanctuary",
      permanent: true,
    },
    ...typeSafeObjectEntries(socials).map(([key, { link }]) => ({
      source: `/${key}`,
      destination: link,
      permanent: true,
    })),
    {
      source: "/vods",
      destination:
        "https://youtube.com/playlist?list=PLtQafKoimfLchTIBfjEJvWODYELZf-nuy",
      permanent: true,
    },
    {
      source: "/vods/twitchcon-2023",
      destination: "https://youtube.com/watch?v=lxK73_PWjI8",
      permanent: true,
    },
    {
      source: "/vods/twitchcon-2024",
      destination: "https://youtube.com/watch?v=b-d1h-dKEeU",
      permanent: true,
    },
    {
      source: "/vods/non-releasable",
      destination: "https://youtube.com/watch?v=3UZjgUMuYeM",
      permanent: true,
    },
    {
      source: "/vods/keeper-talk",
      destination:
        "https://youtube.com/playlist?list=PLtQafKoimfLckLZ5aCtRNXInyBVs6IoYF",
      permanent: true,
    },
    {
      source: "/vods/connor-projects",
      destination:
        "https://youtube.com/playlist?list=PLtQafKoimfLdtIla7qiJCFYDd4qDZG6y-",
      permanent: true,
    },
    {
      source: "/live",
      destination: "https://twitch.tv/alveus",
      permanent: true,
    },
    {
      source: "/live/twitch",
      destination: "https://twitch.tv/alveus",
      permanent: true,
    },
    {
      source: "/live/twitch/chat",
      destination: "https://www.twitch.tv/popout/alveus/chat",
      permanent: true,
    },
    {
      source: "/live/youtube",
      destination: "https://www.youtube.com/@Alveus/live",
      permanent: true,
    },
    // Handled by app/live/youtube/chat/route.ts as the link changes with each stream
    // {
    //   source: "/live/youtube",
    //   destination: "https://www.youtube.com/@Alveus/live/chat",
    //   permanent: true,
    // },
    {
      source: "/updates/ical",
      destination: `https://api.twitch.tv/helix/schedule/icalendar?broadcaster_id=${channels.alveus.id}`,
      permanent: true,
    },
    ...typeSafeObjectEntries(channels)
      .filter(([key]) => isChannelWithCalendarEvents(key))
      .map(([key, { id }]) => ({
        source: `/updates/ical/${key}`,
        destination: `https://api.twitch.tv/helix/schedule/icalendar?broadcaster_id=${id}`,
        permanent: true,
      })),
  ],
  rewrites: async () => [
    // Legacy short link prefix
    {
      source: "/l/:slug*",
      destination: "/go/:slug*",
    },
  ],
  headers: async () => {
    const headers = [
      {
        source: "/:path((?!stream(?:/|$)).*)",
        allowFraming: false,
      },
      {
        // Stream pages are embedded as players and overlays in other applications.
        source: "/stream/:path*",
        allowFraming: true,
      },
    ].map(({ source, allowFraming }) => ({
      source,
      headers: [
        ...(allowFraming
          ? []
          : [{ key: "X-Frame-Options", value: "SAMEORIGIN" }]),
        {
          key: "Content-Security-Policy",
          value:
            [
              !allowFraming && "frame-ancestors 'self';",
              "frame-src 'self'",
              // Allow vercel preview helper (if not in production):
              process.env.VERCEL_ENV &&
                ["development", "preview"].includes(process.env.VERCEL_ENV) &&
                "https://vercel.live/",
              // Cloudflare Stream embeds:
              [
                ...new Set(
                  animalQuest.map(
                    (episode) =>
                      `https://customer-${episode.video.cu}.cloudflarestream.com/`,
                  ),
                ),
              ].join(" "),
              // Twitch embeds:
              "https://embed.twitch.tv/ https://player.twitch.tv/ https://clips.twitch.tv/ https://www.twitch.tv/",
              // YouTube embeds:
              "https://www.youtube-nocookie.com/",
              // Streamable embeds:
              "https://streamable.com/",
              // Prezi embeds:
              "https://prezi.com/",
              // Neon CRM (donation widget):
              "https://alveussanctuary.app.neoncrm.com/",
              // Vote.org embeds:
              "https://register.vote.org/ https://verify.vote.org/ https://ballot.vote.org/",
              // Imgur embeds:
              //"http://imgur.com/ https://imgur.com/ https://imgur.io/",
            ]
              .filter(Boolean)
              .join(" ") + ";",
        },
      ],
    }));

    return [
      ...headers,
      {
        // Generated video assets have content-hashed names (build-scripts/video-loader.ts)
        source: "/videos/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
  compiler: {
    async runAfterProductionCompile({ distDir }) {
      // Wait until all loader workers have reused their cached conversions.
      await pruneVideoCache(distDir);
      await traceServerSourceMaps({ distDir });
    },
  },
  turbopack: {
    rules: {
      // Load markdown files as strings
      "*.md": { type: "text" },
      // Load PDF and audio files as URLs
      "*.pdf": { type: "asset" },
      "*.mp3": { type: "asset" },
      // Videos: ffmpeg generates a poster + compressed variants, served from
      // public/videos (see build-scripts/video-loader.ts)
      "*.{mp4,webm}": [
        {
          condition: { all: [{ not: "foreign" }, "development"] },
          loaders: [{ loader: VIDEO_LOADER, options: { isDevelopment: true } }],
          as: "*.js",
        },
        {
          condition: { all: [{ not: "foreign" }, "production"] },
          loaders: [
            { loader: VIDEO_LOADER, options: { isDevelopment: false } },
          ],
          as: "*.js",
        },
      ],
      // Use the loader's pinned SWC host: native swcPlugins have an incompatible ABI.
      // Wire it directly because withSuperjson also adds a Webpack callback.
      // Based on https://github.com/remorses/next-superjson/blob/3a92473c24f173bdce2c9ac6fda411fda918d479/next-superjson/src/index.ts
      "*": {
        condition: {
          all: [
            { not: "foreign" },
            { path: /(^|\/)src\/pages\/.+\.(tsx|ts|js|mjs|jsx)$/ },
            // The loader skips these and returns them unchanged, so don't run it
            // (the output is parsed as JS). Mirrors next-superjson's shouldBeSkipped
            {
              not: {
                path: /pages\/api\/|(_document|_error)\.(js|jsx|ts|tsx)/,
              },
            },
          ],
        },
        loaders: [
          {
            loader: "next-superjson/dist/turbopackLoader",
            options: {
              pagesDir: resolve(import.meta.dirname, "src/pages"),
              isServer: true,
            },
          },
        ],
        as: "*.js",
      },
    },
  },
  experimental: {
    // Restore scroll position when navigating back
    scrollRestoration: true,
    // Ensure that server-side code is also minified (with source maps)
    serverMinification: true,
    serverSourceMaps: true,
    // Execute parallelization of server builds
    parallelServerBuildTraces: true,
    parallelServerCompiles: true,
  },
  // Move the dev indicator out the way of the consent toggle
  devIndicators: {
    position: "bottom-right",
  },
  transpilePackages: [
    "@alveusgg/donations-core",
    "@alveusgg/neon-crm-api",
    "@alveusgg/data",
  ],
};

export default function nextConfig(phase: string): NextConfig {
  // Only the dev server and builds run the SuperJSON loader, so `next start`
  // doesn't need to compile the plugin (`next typegen` uses the build phase)
  if (phase === PHASE_DEVELOPMENT_SERVER || phase === PHASE_PRODUCTION_BUILD) {
    warmSuperjsonPlugin();
  }
  return config;
}
