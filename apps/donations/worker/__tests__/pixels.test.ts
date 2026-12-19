import type { Donation } from "@alveusgg/donations-core";
import { parse } from "superjson";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PixelsManagerDurableObject } from "../src/managers/pixels";

const { getPixels, createPixels } = vi.hoisted(() => ({
  getPixels: vi.fn(),
  createPixels: vi.fn(),
}));

vi.mock("@sentry/cloudflare", () => ({
  instrumentDurableObjectWithSentry: (_config: unknown, base: unknown) => base,
  captureException: vi.fn(),
  setTags: vi.fn(),
}));
vi.mock("@trpc/client", () => ({
  createTRPCProxyClient: () => ({
    donations: {
      getPixels: { query: getPixels },
      createPixels: { mutate: createPixels },
    },
  }),
  httpLink: vi.fn(),
}));

function makePixelsManager() {
  const send = vi.fn();
  const socket = { readyState: 1, send } as unknown as WebSocket;
  const ctx = {
    blockConcurrencyWhile: <T>(fn: () => Promise<T>) => fn(),
    getWebSockets: () => [socket],
  } as unknown as DurableObjectState;
  const env = {
    MURAL_ID: "two",
    SHARED_KEY: "shared-key",
    GRID_URL: "https://example.com/grid.json",
    SITE_URL: "https://website.example.com",
    NEON_PIXEL_CAMPAIGN_ID: "2",
    NEON_PIXEL_FUND_ID: "2",
    PAYPAL_PIXEL_CAMPAIGN_ID: "wolf",
  } as Env;

  return {
    send,
    manager: new PixelsManagerDurableObject(ctx, env),
  };
}

const twitchSubDonation: Donation = {
  id: "sub-1",
  provider: "twitchsubscription",
  providerUniqueId: "msg-1",
  amount: 0,
  receivedAt: new Date("2026-10-15T00:00:00Z"),
  donatedBy: { primary: "username", username: "viewer" },
  tags: { twitchBroadcasterId: "123" },
  providerMetadata: {
    twitchBroadcasterId: "123",
    twitchSubscription: {
      type: "subscription",
      tier: "1000",
    },
  },
};

const smallPixelDonation: Donation = {
  id: "paypal-small",
  provider: "paypal",
  providerUniqueId: "pp-1",
  amount: 1000,
  receivedAt: new Date("2026-10-15T00:01:00Z"),
  donatedBy: { primary: "displayName", displayName: "Donor" },
  tags: { campaign: "wolf" },
  providerMetadata: { payerId: "payer-1" },
};

const qualifyingPixelDonation: Donation = {
  id: "paypal-big",
  provider: "paypal",
  providerUniqueId: "pp-2",
  amount: 10000,
  receivedAt: new Date("2026-10-15T00:02:00Z"),
  donatedBy: { primary: "displayName", displayName: "BigDonor" },
  tags: { campaign: "wolf" },
  providerMetadata: { payerId: "payer-2" },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("WebSocket", { OPEN: 1 });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        columns: 2,
        rows: 2,
        size: 10,
        squares: {
          "0:0": "AAAA",
          "0:1": "BBBB",
          "1:0": "CCCC",
          "1:1": "DDDD",
        },
      }),
    ),
  );
  getPixels.mockResolvedValue([]);
  createPixels.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PixelsManagerDurableObject", () => {
  it("skips createPixels and websocket alerts for Twitch subscription donations", async () => {
    const { manager, send } = makePixelsManager();

    await manager.process([twitchSubDonation]);

    expect(createPixels).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("broadcasts eligible pixel donations while ignoring ineligible ones in the same batch", async () => {
    const { manager, send } = makePixelsManager();

    await manager.process([
      twitchSubDonation,
      smallPixelDonation,
      qualifyingPixelDonation,
    ]);

    expect(createPixels).toHaveBeenCalledTimes(1);
    expect(createPixels).toHaveBeenCalledWith({
      pixels: [
        expect.objectContaining({
          donationId: "paypal-big",
          identifier: "BigDonor",
        }),
      ],
    });

    expect(send).toHaveBeenCalledTimes(2);
    const messages = send.mock.calls.map(([raw]) =>
      parse<{
        type: string;
        payload: { amount: number; identifier: string; pixels: unknown[] };
      }>(raw as string),
    );
    expect(messages).toEqual([
      {
        type: "update",
        payload: { amount: 1000, identifier: "Donor", pixels: [] },
      },
      {
        type: "update",
        payload: {
          amount: 10000,
          identifier: "BigDonor",
          pixels: [expect.objectContaining({ donationId: "paypal-big" })],
        },
      },
    ]);
  });
});
