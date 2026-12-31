import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DonationStorage } from "../src/providers/storage";
import { createSignatureFromRequest } from "../src/providers/twitch/crypto";
import { TwitchSubscriptionDonationProvider } from "../src/providers/twitch/subscription";
import { TwitchDonationProvider } from "../src/providers/twitch/twitch";

const { mutate } = vi.hoisted(() => ({ mutate: vi.fn() }));
vi.mock("@trpc/client", () => ({
  createTRPCProxyClient: () => ({
    adminTwitch: { setupWebhookSubscription: { mutate } },
  }),
  httpLink: vi.fn(),
}));
const service = {
  add: vi.fn(async () => 1),
  remove: vi.fn(async () => {}),
  config: { get: vi.fn(), set: vi.fn() },
} satisfies DonationStorage;
const env = {
  TWITCH_SUBSCRIPTION_SECRET: "new-environment-secret",
  TWITCH_CHARITY_NAME: "Alveus Sanctuary",
  SITE_URL: "https://website.example.com",
  SELF_URL: "https://worker.example.com",
  SHARED_KEY: "shared-key",
} as Env;

async function signedRequest(
  type: string,
  body: unknown,
  secret: string,
  options: {
    path?: string;
    messageId?: string | null;
    timestamp?: string;
  } = {},
) {
  const headers: Record<string, string> = {
    "Twitch-Eventsub-Message-Type": type,
    "Twitch-Eventsub-Message-Timestamp":
      options.timestamp ?? new Date().toISOString(),
  };
  if (options.messageId !== null) {
    headers["Twitch-Eventsub-Message-Id"] = options.messageId ?? "test-message";
  }
  const request = new Request(
    `${env.SELF_URL}${options.path ?? "/donations/twitch/live"}`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    },
  );
  request.headers.set(
    "Twitch-Eventsub-Message-Signature",
    await createSignatureFromRequest(request, secret),
  );
  return request;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("Twitch callback availability during reconciliation", () => {
  it("reuses the cached secret and checks subscriptions despite previously saved config", async () => {
    service.config.get.mockResolvedValue({ secret: "cached-signing-secret" });
    const provider = await TwitchDonationProvider.init(service, env);
    expect(mutate).not.toHaveBeenCalled();
    await provider.registerWebhook(env);

    expect(mutate).toHaveBeenCalledWith({
      event: { type: "channel.charity_campaign.donate", version: "1" },
      url: `${env.SELF_URL}/donations/twitch/live`,
      secret: "cached-signing-secret",
    });
    expect(service.config.set).not.toHaveBeenCalled();
  });

  it("persists a new secret and answers challenges while registration is pending", async () => {
    const provider = await TwitchDonationProvider.init(service, env);
    expect(service.config.set).toHaveBeenCalledWith("twitch", {
      secret: env.TWITCH_SUBSCRIPTION_SECRET,
    });
    expect(mutate).not.toHaveBeenCalled();
    mutate.mockReturnValue(new Promise(() => {}));
    void provider.registerWebhook(env);

    const response = await provider.handle(
      await signedRequest(
        "webhook_callback_verification",
        { challenge: "verification-challenge" },
        env.TWITCH_SUBSCRIPTION_SECRET!,
      ),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("verification-challenge");
    expect(service.add).not.toHaveBeenCalled();
  });

  it("keeps the shared secret after a signed revocation so other channels still verify", async () => {
    const secret = "cached-signing-secret";
    service.config.get.mockResolvedValue({ secret });
    const provider = await TwitchDonationProvider.init(service, env);
    const revoked = await provider.handle(
      await signedRequest(
        "revocation",
        {
          subscription: {
            id: "revoked-alveus",
            type: "channel.charity_campaign.donate",
            version: "1",
            status: "notification_failures_exceeded",
            condition: { broadcaster_user_id: "alveus" },
            transport: {
              method: "webhook",
              callback: `${env.SELF_URL}/donations/twitch/live`,
            },
          },
        },
        secret,
      ),
    );
    expect(revoked.status).toBe(201);
    expect(service.config.set).not.toHaveBeenCalled();
    const response = await provider.handle(
      await signedRequest(
        "webhook_callback_verification",
        { challenge: "maya-still-works" },
        secret,
      ),
    );
    expect(await response.text()).toBe("maya-still-works");
  });

  it("rejects an unsigned revocation", async () => {
    service.config.get.mockResolvedValue({ secret: "cached-signing-secret" });
    const provider = await TwitchDonationProvider.init(service, env);
    const response = await provider.handle(
      await signedRequest("revocation", {}, "wrong-secret"),
    );
    expect(response.status).toBe(401);
    expect(service.config.set).not.toHaveBeenCalled();
  });
});

describe("Twitch subscription provider", () => {
  const subPath = "/donations/twitchsubscription/live";

  it("reuses the cached secret and reconciles all three subscription event types for Alveus only", async () => {
    service.config.get.mockResolvedValue({ secret: "cached-signing-secret" });
    const provider = await TwitchSubscriptionDonationProvider.init(
      service,
      env,
    );
    expect(mutate).not.toHaveBeenCalled();

    await provider.registerWebhook(env);

    expect(mutate).toHaveBeenCalledTimes(3);
    for (const type of [
      "channel.subscribe",
      "channel.subscription.gift",
      "channel.subscription.message",
    ]) {
      expect(mutate).toHaveBeenCalledWith({
        event: { type, version: "1" },
        url: `${env.SELF_URL}${subPath}`,
        secret: "cached-signing-secret",
        alveusOnly: true,
      });
    }
    expect(service.config.set).not.toHaveBeenCalled();
  });

  it("persists a new secret, answers verification challenges while pending, and keeps the secret on revocation", async () => {
    const provider = await TwitchSubscriptionDonationProvider.init(
      service,
      env,
    );
    expect(service.config.set).toHaveBeenCalledWith("twitchsubscription", {
      secret: env.TWITCH_SUBSCRIPTION_SECRET,
    });
    expect(mutate).not.toHaveBeenCalled();

    mutate.mockReturnValue(new Promise(() => {}));
    void provider.registerWebhook(env);

    const challenge = await provider.handle(
      await signedRequest(
        "webhook_callback_verification",
        { challenge: "sub-challenge" },
        env.TWITCH_SUBSCRIPTION_SECRET!,
        { path: subPath },
      ),
    );
    expect(challenge.status).toBe(200);
    expect(await challenge.text()).toBe("sub-challenge");

    service.config.set.mockClear();
    const revoked = await provider.handle(
      await signedRequest(
        "revocation",
        {
          subscription: {
            id: "revoked-sub",
            type: "channel.subscribe",
            version: "1",
            status: "notification_failures_exceeded",
            condition: { broadcaster_user_id: "alveus" },
            transport: {
              method: "webhook",
              callback: `${env.SELF_URL}${subPath}`,
            },
          },
        },
        env.TWITCH_SUBSCRIPTION_SECRET!,
        { path: subPath },
      ),
    );
    expect(revoked.status).toBe(201);
    expect(service.config.set).not.toHaveBeenCalled();
  });

  it("ignores gift-recipient subscribe events and stores anonymous gifts and resub notes", async () => {
    const secret = "cached-signing-secret";
    service.config.get.mockResolvedValue({ secret });
    const provider = await TwitchSubscriptionDonationProvider.init(
      service,
      env,
    );

    const giftedRecipient = await provider.handle(
      await signedRequest(
        "notification",
        {
          subscription: {
            id: "sub-1",
            type: "channel.subscribe",
            version: "1",
            status: "enabled",
            condition: { broadcaster_user_id: "123" },
            transport: {
              method: "webhook",
              callback: `${env.SELF_URL}${subPath}`,
            },
          },
          event: {
            broadcaster_user_id: "123",
            user_id: "456",
            user_login: "recipient",
            user_name: "Recipient",
            tier: "1000",
            is_gift: true,
          },
        },
        secret,
        { path: subPath, messageId: "msg-gift-recipient" },
      ),
    );
    expect(giftedRecipient.status).toBe(201);
    expect(service.add).not.toHaveBeenCalled();

    const anonGift = await provider.handle(
      await signedRequest(
        "notification",
        {
          subscription: {
            id: "sub-2",
            type: "channel.subscription.gift",
            version: "1",
            status: "enabled",
            condition: { broadcaster_user_id: "123" },
            transport: {
              method: "webhook",
              callback: `${env.SELF_URL}${subPath}`,
            },
          },
          event: {
            broadcaster_user_id: "123",
            user_id: null,
            user_login: null,
            user_name: null,
            tier: "1000",
            total: 5,
            cumulative_total: null,
            is_anonymous: true,
          },
        },
        secret,
        {
          path: subPath,
          messageId: "msg-anon-gift",
          timestamp: "2026-10-15T12:00:00.000Z",
        },
      ),
    );
    expect(anonGift.status).toBe(201);
    expect(service.add).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "twitchsubscription",
        providerUniqueId: "msg-anon-gift",
        amount: 0,
        receivedAt: new Date("2026-10-15T12:00:00.000Z"),
        donatedBy: { primary: "username", username: "Anonymous" },
        note: undefined,
        providerMetadata: expect.objectContaining({
          twitchSubscription: expect.objectContaining({
            type: "gift",
            tier: "1000",
            total: 5,
            isAnonymous: true,
          }),
        }),
      }),
    );

    const resub = await provider.handle(
      await signedRequest(
        "notification",
        {
          subscription: {
            id: "sub-3",
            type: "channel.subscription.message",
            version: "1",
            status: "enabled",
            condition: { broadcaster_user_id: "123" },
            transport: {
              method: "webhook",
              callback: `${env.SELF_URL}${subPath}`,
            },
          },
          event: {
            broadcaster_user_id: "123",
            user_id: "789",
            user_login: "loyalviewer",
            user_name: "LoyalViewer",
            tier: "2000",
            cumulative_months: 12,
            duration_months: 3,
            streak_months: 12,
            message: { text: "Love the sanctuary!", emotes: [] },
          },
        },
        secret,
        { path: subPath, messageId: "msg-resub" },
      ),
    );
    expect(resub.status).toBe(201);
    expect(service.add).toHaveBeenLastCalledWith(
      expect.objectContaining({
        providerUniqueId: "msg-resub",
        donatedBy: { primary: "username", username: "loyalviewer" },
        note: "Love the sanctuary!",
        providerMetadata: expect.objectContaining({
          twitchSubscription: expect.objectContaining({
            type: "resubscription",
            tier: "2000",
            cumulativeMonths: 12,
            durationMonths: 3,
          }),
        }),
      }),
    );
  });

  it("returns 400 without clearing config when message id is missing", async () => {
    const secret = "cached-signing-secret";
    service.config.get.mockResolvedValue({ secret });
    const provider = await TwitchSubscriptionDonationProvider.init(
      service,
      env,
    );

    const response = await provider.handle(
      await signedRequest("notification", {}, secret, {
        path: subPath,
        messageId: null,
      }),
    );
    expect(response.status).toBe(400);
    expect(service.config.set).not.toHaveBeenCalled();
  });
});
