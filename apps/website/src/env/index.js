/**
 * This file is included in `/next.config.js` which ensures the app isn't built with invalid env vars.
 */
import { parseWishlistCampaignCategories } from "@alveusgg/neon-crm-api/wishlist-campaigns";
import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

import {
  checkBase64UrlEncoded,
  checkPrivateKey,
  checkPublicKey,
  checkSubject,
} from "./vapid.js";

/**
 * @template {import("zod").ZodTypeAny} T
 * @param {T} schema
 * @returns {import("zod").ZodPipe<import("zod").ZodString, import("zod").ZodTransform<import("zod").infer<T>[]>>}
 */
const listOfSchema = (schema) =>
  z.string().transform((val, ctx) => {
    if (val.trim() === "") {
      return [];
    }

    const items = [];
    for (const item of val.split(" ")) {
      const parsed = schema.safeParse(item.trim());
      if (!parsed.success) {
        parsed.error.issues.forEach(({ ...issue }) => ctx.addIssue(issue));
        return z.NEVER;
      }

      items.push(parsed.data);
    }
    return items;
  });

/**
 * Comma-separated list of `<label>:<base64 32-byte key>` entries with unique labels, parsed in order.
 *
 * @param {string} name What the label is called in error messages, e.g. `key id`
 */
const labeledKeysSchema = (name) =>
  z
    .string()
    .regex(
      /^[a-z0-9]{1,16}:[A-Za-z0-9+/]{43}=(,[a-z0-9]{1,16}:[A-Za-z0-9+/]{43}=)*$/,
      `Must be a comma-separated list of <${name}>:<base64 32-byte key>`,
    )
    .transform((val) =>
      val.split(",").map((entry) => {
        const [label = "", key = ""] = entry.split(":");
        return { label, key };
      }),
    )
    .refine(
      (keys) => new Set(keys.map(({ label }) => label)).size === keys.length,
      `Each ${name} must be unique`,
    );

export const env = createEnv({
  server: {
    DATABASE_URL: z.url(),
    DATA_ENCRYPTION_PASSPHRASE: z.string().length(32),
    DATA_ENCRYPTION_KEYS: labeledKeysSchema("key id"),
    DATA_BLIND_INDEX_KEY: z
      .string()
      .regex(/^[A-Za-z0-9+/]{43}=$/, "Must be a base64 32-byte key"),
    NODE_ENV: z
      .literal(["development", "test", "production"])
      .default("production"),
    NEXTAUTH_SECRET:
      process.env.NODE_ENV === "production"
        ? z.string().min(1)
        : z.string().min(1).optional(),
    NEXTAUTH_URL: z.preprocess(
      // This makes Vercel deployments not fail if you don't set NEXTAUTH_URL
      // Since NextAuth.js automatically uses the VERCEL_URL if present.
      (str) => process.env.VERCEL_URL || str,
      // VERCEL_URL doesn't include `https` so it cant be validated as a URL
      process.env.VERCEL_URL ? z.string() : z.url(),
    ),
    TWITCH_CLIENT_ID: z.string(),
    TWITCH_CLIENT_SECRET: z.string(),
    OAUTH_PRIVATE_KEY_PEM: z.string().optional(),
    OAUTH_KID: z.string().optional(),
    OAUTH_CLIENTS_JSON: z.string().optional(),
    CAM_MANAGER_URL: z
      .url()
      .refine((value) => {
        const url = new URL(value);
        return (
          !url.username &&
          !url.password &&
          (url.protocol === "https:" ||
            (url.protocol === "http:" &&
              ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
        );
      }, "Use HTTPS, or loopback HTTP for local cams-manager")
      .optional(),
    TWITCH_EXCLUDED_CLIPS: listOfSchema(z.string()).optional(),
    // The Twitch account that posts chat alerts, AlveusGG if unset
    TWITCH_ALERTS_USER_ID: z.string().optional(),
    CRON_SECRET: z.string().optional(),
    WEATHER_API_KEY: z.string().optional(),
    WEATHER_STATION_ID: z.string().optional(),
    YOUTUBE_API_KEY: z.string().optional(),
    DISABLE_ADMIN_AUTH: z.stringbool().optional().default(false),
    SUPER_USER_IDS: z.string(),
    WEB_PUSH_VAPID_PRIVATE_KEY: z
      .string()
      .check(checkBase64UrlEncoded)
      .check(checkPrivateKey)
      .optional(),
    WEB_PUSH_VAPID_SUBJECT: z.string().check(checkSubject).optional(),
    FILE_STORAGE_CDN_URL: z.string().optional(),
    FILE_STORAGE_ENDPOINT: z.string(),
    FILE_STORAGE_KEY: z.string(),
    FILE_STORAGE_REGION: z.string(),
    FILE_STORAGE_SECRET: z.string(),
    FILE_STORAGE_BUCKET: z.string(),
    FILE_STORAGE_PATH_STYLE: z.stringbool().optional().default(false),
    UPSTASH_QSTASH_URL: z.url().optional(),
    UPSTASH_QSTASH_KEY: z.string().optional(),
    // Required when using QStash, to verify requests are from QStash
    UPSTASH_QSTASH_CURRENT_SIGNING_KEY: process.env.UPSTASH_QSTASH_URL
      ? z.string().min(1)
      : z.string().optional(),
    UPSTASH_QSTASH_NEXT_SIGNING_KEY: process.env.UPSTASH_QSTASH_URL
      ? z.string().min(1)
      : z.string().optional(),
    UPSTASH_REDIS_REST_URL: z.url().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
    REDIS_URL: z.string().optional(),
    PUSH_LANG: z.string().default("en"),
    PUSH_TEXT_DIR: z.literal(["ltr", "rtl"]).default("ltr"),
    PUSH_BATCH_SIZE: z.coerce.number().int().min(1).default(50),
    PUSH_BATCH_DELAY_MS: z.coerce.number().int().min(1).default(1_000),
    PUSH_MAX_ATTEMPTS: z.coerce.number().int().min(1).default(5),
    PUSH_RETRY_DELAY_MS: z.coerce.number().int().min(1).default(10_000),
    DISCORD_BOT_TOKEN: z.string().optional(),
    DISCORD_CALENDAR_EVENT_GUILD_IDS: listOfSchema(
      z.string().regex(/^[0-9]+$/),
    ).optional(),
    DISCORD_CHANNEL_WEBHOOK_NAME: z.string().default("Alveus Updates"),
    DISCORD_CHANNEL_WEBHOOK_URLS_STREAM_NOTIFICATION: listOfSchema(
      z.url(),
    ).optional(),
    DISCORD_CHANNEL_WEBHOOK_TO_EVERYONE_ANNOUNCEMENT: z
      .stringbool()
      .optional()
      .default(false),
    DISCORD_CHANNEL_WEBHOOK_URLS_ANNOUNCEMENT: listOfSchema(z.url()).optional(),
    DISCORD_CHANNEL_WEBHOOK_TO_EVERYONE_STREAM_NOTIFICATION: z
      .stringbool()
      .optional()
      .default(false),
    CF_STREAM_KEY_ID: z.string().optional(),
    CF_STREAM_KEY_JWK: z.string().optional(),
    CF_STREAM_LOLA_VIDEO_ID: z.string().optional(),
    CF_STREAM_HOST: z.string().optional(),
    TRPC_API_SHARED_KEY: labeledKeysSchema("label").default([]),
    DONATIONS_MANAGER_API_KEY_LABEL: z.string().min(1).optional(),
    PIXELS_AUDIT_LOG_DISCORD_WEBHOOK_URL: z.url().optional(),
    SENTRY_DSN: z.url().optional(),
    NEON_CRM_ORG_ID: z
      .string()
      .regex(/^[a-z0-9-]+$/i)
      .default("alveussanctuary"),
    NEON_CRM_BASE_URL: z
      .httpUrl()
      .refine((url) => url.endsWith("/"))
      .default("https://api.neoncrm.com/v2/"),
    NEON_CRM_API_KEY: z.string().optional(),
    NEON_OAUTH_CLIENT_ID: z.string().optional(),
    NEON_OAUTH_CLIENT_SECRET: z.string().optional(),
    PAYPAL_ENV: z.literal(["sandbox", "live"]).default("sandbox"),
    PAYPAL_CLIENT_ID: z.string().optional(),
    PAYPAL_CLIENT_SECRET: z.string().optional(),
    PAYPAL_WEBHOOK_ID: z.string().optional(),
    DISCORD_WISHLIST_WEBHOOK_URL: z.url().optional(),
    WISHLIST_ADDITIONAL_CAMPAIGN_CATEGORIES: z
      .string()
      .optional()
      .superRefine((val, ctx) => {
        try {
          parseWishlistCampaignCategories(val);
        } catch (err) {
          ctx.addIssue({
            code: "custom",
            message: err instanceof Error ? err.message : String(err),
          });
        }
      }),
  },
  client: {
    NEXT_PUBLIC_NODE_ENV: z
      .literal(["development", "test", "production"])
      .optional()
      .default("development"),
    NEXT_PUBLIC_BASE_URL: z.url().refine((url) => !url.endsWith("/")),
    NEXT_PUBLIC_SHORT_BASE_URL: z
      .url()
      .refine((url) => !url.endsWith("/"))
      .optional(),
    NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY: z
      .string()
      .check(checkBase64UrlEncoded)
      .check(checkPublicKey)
      .optional(),
    NEXT_PUBLIC_NOINDEX: z.stringbool().optional(),
    NEXT_PUBLIC_STREAM_OVERLAY_THEME: z.string().optional(),
    NEXT_PUBLIC_GLOBAL_PROMOTION_TITLE: z.string().optional(),
    NEXT_PUBLIC_GLOBAL_PROMOTION_CTA: z.string().optional(),
    NEXT_PUBLIC_GLOBAL_PROMOTION_LINK: z.string().optional(),
    NEXT_PUBLIC_GLOBAL_PROMOTION_EXTERNAL: z
      .stringbool()
      .optional()
      .default(false),
    NEXT_PUBLIC_GLOBAL_PROMOTION_EXCLUDED: z.string().optional(),
    NEXT_PUBLIC_DONATION_EVENT_TITLE: z.string().optional(),
    NEXT_PUBLIC_DONATION_EVENT_DESCRIPTION: z.string().optional(),
    NEXT_PUBLIC_DONATION_EVENT_CTA: z.string().optional(),
    NEXT_PUBLIC_DONATION_EVENT_LINK: z.string().optional(),
    NEXT_PUBLIC_DONATION_EVENT_EXTERNAL: z
      .stringbool()
      .optional()
      .default(false),
    NEXT_PUBLIC_DONATIONS_MANAGER_URL: z.string().optional(),
    NEXT_PUBLIC_DONATIONS_DEMO_MODE: z.stringbool().optional(),
    NEXT_PUBLIC_PIXELS_RENAME_LOCK_DURATION_MS: z.coerce
      .number()
      .int()
      .optional()
      .default(60 * 1000),
  },
  /**
   * You can't destruct `process.env` as a regular object, so you have to do
   * it manually here. This is because Next.js evaluates this at build time,
   * and only used environment variables are included in the build.
   */
  runtimeEnv: {
    // Server:
    DATABASE_URL: process.env.DATABASE_URL,
    DATA_ENCRYPTION_PASSPHRASE: process.env.DATA_ENCRYPTION_PASSPHRASE,
    DATA_ENCRYPTION_KEYS: process.env.DATA_ENCRYPTION_KEYS,
    DATA_BLIND_INDEX_KEY: process.env.DATA_BLIND_INDEX_KEY,
    NODE_ENV: process.env.NODE_ENV || "production",
    NEXTAUTH_SECRET:
      process.env.NODE_ENV === "production"
        ? process.env.NEXTAUTH_SECRET
        : undefined,
    NEXTAUTH_URL: process.env.VERCEL_URL || process.env.NEXTAUTH_URL,
    TWITCH_CLIENT_ID: process.env.TWITCH_CLIENT_ID,
    TWITCH_CLIENT_SECRET: process.env.TWITCH_CLIENT_SECRET,
    OAUTH_PRIVATE_KEY_PEM: process.env.OAUTH_PRIVATE_KEY_PEM,
    OAUTH_KID: process.env.OAUTH_KID,
    OAUTH_CLIENTS_JSON: process.env.OAUTH_CLIENTS_JSON,
    CAM_MANAGER_URL: process.env.CAM_MANAGER_URL,
    TWITCH_EXCLUDED_CLIPS: process.env.TWITCH_EXCLUDED_CLIPS,
    TWITCH_ALERTS_USER_ID: process.env.TWITCH_ALERTS_USER_ID,
    CRON_SECRET: process.env.CRON_SECRET,
    WEATHER_API_KEY: process.env.WEATHER_API_KEY,
    WEATHER_STATION_ID: process.env.WEATHER_STATION_ID,
    YOUTUBE_API_KEY: process.env.YOUTUBE_API_KEY,
    DISABLE_ADMIN_AUTH: process.env.DISABLE_ADMIN_AUTH,
    SUPER_USER_IDS: process.env.SUPER_USER_IDS,
    WEB_PUSH_VAPID_PRIVATE_KEY: process.env.WEB_PUSH_VAPID_PRIVATE_KEY,
    WEB_PUSH_VAPID_SUBJECT: process.env.WEB_PUSH_VAPID_SUBJECT,
    FILE_STORAGE_CDN_URL: process.env.FILE_STORAGE_CDN_URL,
    FILE_STORAGE_ENDPOINT: process.env.FILE_STORAGE_ENDPOINT,
    FILE_STORAGE_KEY: process.env.FILE_STORAGE_KEY,
    FILE_STORAGE_REGION: process.env.FILE_STORAGE_REGION,
    FILE_STORAGE_SECRET: process.env.FILE_STORAGE_SECRET,
    FILE_STORAGE_BUCKET: process.env.FILE_STORAGE_BUCKET,
    FILE_STORAGE_PATH_STYLE: process.env.FILE_STORAGE_PATH_STYLE,
    UPSTASH_QSTASH_URL: process.env.UPSTASH_QSTASH_URL,
    UPSTASH_QSTASH_KEY: process.env.UPSTASH_QSTASH_KEY,
    UPSTASH_QSTASH_CURRENT_SIGNING_KEY:
      process.env.UPSTASH_QSTASH_CURRENT_SIGNING_KEY,
    UPSTASH_QSTASH_NEXT_SIGNING_KEY:
      process.env.UPSTASH_QSTASH_NEXT_SIGNING_KEY,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    REDIS_URL: process.env.REDIS_URL,
    PUSH_LANG: process.env.PUSH_LANG,
    PUSH_TEXT_DIR: process.env.PUSH_TEXT_DIR,
    PUSH_BATCH_SIZE: process.env.PUSH_BATCH_SIZE,
    PUSH_BATCH_DELAY_MS: process.env.PUSH_BATCH_DELAY_MS,
    PUSH_MAX_ATTEMPTS: process.env.PUSH_MAX_ATTEMPTS,
    PUSH_RETRY_DELAY_MS: process.env.PUSH_RETRY_DELAY_MS,
    DISCORD_BOT_TOKEN: process.env.DISCORD_BOT_TOKEN,
    DISCORD_CALENDAR_EVENT_GUILD_IDS:
      process.env.DISCORD_CALENDAR_EVENT_GUILD_IDS,
    DISCORD_CHANNEL_WEBHOOK_NAME: process.env.DISCORD_CHANNEL_WEBHOOK_NAME,
    DISCORD_CHANNEL_WEBHOOK_URLS_STREAM_NOTIFICATION:
      process.env.DISCORD_CHANNEL_WEBHOOK_URLS_STREAM_NOTIFICATION,
    DISCORD_CHANNEL_WEBHOOK_TO_EVERYONE_ANNOUNCEMENT:
      process.env.DISCORD_CHANNEL_WEBHOOK_TO_EVERYONE_ANNOUNCEMENT,
    DISCORD_CHANNEL_WEBHOOK_URLS_ANNOUNCEMENT:
      process.env.DISCORD_CHANNEL_WEBHOOK_URLS_ANNOUNCEMENT,
    DISCORD_CHANNEL_WEBHOOK_TO_EVERYONE_STREAM_NOTIFICATION:
      process.env.DISCORD_CHANNEL_WEBHOOK_TO_EVERYONE_STREAM_NOTIFICATION,
    CF_STREAM_KEY_ID: process.env.CF_STREAM_KEY_ID,
    CF_STREAM_KEY_JWK: process.env.CF_STREAM_KEY_JWK,
    CF_STREAM_LOLA_VIDEO_ID: process.env.CF_STREAM_LOLA_VIDEO_ID,
    CF_STREAM_HOST: process.env.CF_STREAM_HOST,
    TRPC_API_SHARED_KEY: process.env.TRPC_API_SHARED_KEY || undefined,
    DONATIONS_MANAGER_API_KEY_LABEL:
      process.env.DONATIONS_MANAGER_API_KEY_LABEL || undefined,
    PIXELS_AUDIT_LOG_DISCORD_WEBHOOK_URL:
      process.env.PIXELS_AUDIT_LOG_DISCORD_WEBHOOK_URL,
    SENTRY_DSN: process.env.SENTRY_DSN,
    NEON_CRM_ORG_ID: process.env.NEON_CRM_ORG_ID || undefined,
    NEON_CRM_BASE_URL: process.env.NEON_CRM_BASE_URL || undefined,
    NEON_CRM_API_KEY: process.env.NEON_CRM_API_KEY || undefined,
    NEON_OAUTH_CLIENT_ID: process.env.NEON_OAUTH_CLIENT_ID,
    NEON_OAUTH_CLIENT_SECRET: process.env.NEON_OAUTH_CLIENT_SECRET,
    PAYPAL_ENV: process.env.PAYPAL_ENV || undefined,
    PAYPAL_CLIENT_ID: process.env.PAYPAL_CLIENT_ID || undefined,
    PAYPAL_CLIENT_SECRET: process.env.PAYPAL_CLIENT_SECRET || undefined,
    PAYPAL_WEBHOOK_ID: process.env.PAYPAL_WEBHOOK_ID || undefined,
    DISCORD_WISHLIST_WEBHOOK_URL:
      process.env.DISCORD_WISHLIST_WEBHOOK_URL || undefined,
    WISHLIST_ADDITIONAL_CAMPAIGN_CATEGORIES:
      process.env.WISHLIST_ADDITIONAL_CAMPAIGN_CATEGORIES || undefined,

    // Client:
    NEXT_PUBLIC_NODE_ENV: process.env.NODE_ENV,
    // If there is a NEXT_PUBLIC_VERCEL_URL set, use that like NextAuth.js does
    NEXT_PUBLIC_BASE_URL: process.env.NEXT_PUBLIC_VERCEL_URL
      ? `https://${process.env.NEXT_PUBLIC_VERCEL_URL}`
      : process.env.NEXT_PUBLIC_BASE_URL,
    NEXT_PUBLIC_SHORT_BASE_URL: process.env.NEXT_PUBLIC_SHORT_BASE_URL,
    NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY:
      process.env.NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY,
    NEXT_PUBLIC_NOINDEX: process.env.NEXT_PUBLIC_NOINDEX,
    NEXT_PUBLIC_STREAM_OVERLAY_THEME:
      process.env.NEXT_PUBLIC_STREAM_OVERLAY_THEME,
    NEXT_PUBLIC_GLOBAL_PROMOTION_TITLE:
      process.env.NEXT_PUBLIC_GLOBAL_PROMOTION_TITLE,
    NEXT_PUBLIC_GLOBAL_PROMOTION_CTA:
      process.env.NEXT_PUBLIC_GLOBAL_PROMOTION_CTA,
    NEXT_PUBLIC_GLOBAL_PROMOTION_LINK:
      process.env.NEXT_PUBLIC_GLOBAL_PROMOTION_LINK,
    NEXT_PUBLIC_GLOBAL_PROMOTION_EXTERNAL:
      process.env.NEXT_PUBLIC_GLOBAL_PROMOTION_EXTERNAL,
    NEXT_PUBLIC_GLOBAL_PROMOTION_EXCLUDED:
      process.env.NEXT_PUBLIC_GLOBAL_PROMOTION_EXCLUDED,
    NEXT_PUBLIC_DONATION_EVENT_TITLE:
      process.env.NEXT_PUBLIC_DONATION_EVENT_TITLE,
    NEXT_PUBLIC_DONATION_EVENT_DESCRIPTION:
      process.env.NEXT_PUBLIC_DONATION_EVENT_DESCRIPTION,
    NEXT_PUBLIC_DONATION_EVENT_CTA: process.env.NEXT_PUBLIC_DONATION_EVENT_CTA,
    NEXT_PUBLIC_DONATION_EVENT_LINK:
      process.env.NEXT_PUBLIC_DONATION_EVENT_LINK,
    NEXT_PUBLIC_DONATION_EVENT_EXTERNAL:
      process.env.NEXT_PUBLIC_DONATION_EVENT_EXTERNAL,
    NEXT_PUBLIC_DONATIONS_MANAGER_URL:
      process.env.NEXT_PUBLIC_DONATIONS_MANAGER_URL,
    NEXT_PUBLIC_DONATIONS_DEMO_MODE:
      process.env.NEXT_PUBLIC_DONATIONS_DEMO_MODE,
    NEXT_PUBLIC_PIXELS_RENAME_LOCK_DURATION_MS:
      process.env.NEXT_PUBLIC_PIXELS_RENAME_LOCK_DURATION_MS,
  },
  /**
   * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation.
   * This is especially useful for Docker builds.
   */
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
});
