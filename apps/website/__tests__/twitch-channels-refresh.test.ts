import { afterEach, describe, expect, test, vi } from "vitest";

import type * as Database from "@alveusgg/database";

import { refreshTwitchChannels } from "@/server/db/twitch-channels";
import { refreshAccessToken } from "@/server/utils/oauth2";

import { channels } from "@/data/twitch";

const { mockEnv, mockPrisma } = vi.hoisted(() => ({
  mockEnv: {
    TWITCH_CLIENT_ID: "client-id",
    TWITCH_CLIENT_SECRET: "client-secret",
    TWITCH_ALERTS_USER_ID: undefined as string | undefined,
  },
  mockPrisma: {
    twitchChannel: { findMany: vi.fn() },
    account: { findFirst: vi.fn() },
  },
}));

vi.mock("@/env", () => ({ env: mockEnv }));
vi.mock("@alveusgg/database", async (importOriginal) => ({
  ...(await importOriginal<typeof Database>()),
  prisma: mockPrisma,
}));
vi.mock("@/server/utils/oauth2", () => ({
  refreshAccessToken: vi.fn(() => Promise.resolve()),
}));

const account = (id: string) => ({
  id,
  access_token: `${id}-access`,
  refresh_token: `${id}-refresh`,
  expires_at: null,
});

const refreshedAccountIds = () =>
  vi.mocked(refreshAccessToken).mock.calls.map((call) => call[3]);

afterEach(() => {
  mockEnv.TWITCH_ALERTS_USER_ID = undefined;
  vi.clearAllMocks();
});

describe("refreshTwitchChannels", () => {
  test("refreshes the alerts user's token when it isn't linked to a channel", async () => {
    mockEnv.TWITCH_ALERTS_USER_ID = "alerts-user-id";
    mockPrisma.twitchChannel.findMany.mockResolvedValue([
      { broadcasterAccount: account("broadcaster"), moderatorAccount: null },
    ]);
    mockPrisma.account.findFirst.mockResolvedValue(account("alerts-user"));

    await refreshTwitchChannels();

    expect(mockPrisma.account.findFirst).toHaveBeenCalledWith({
      where: { provider: "twitch", providerAccountId: "alerts-user-id" },
    });
    expect(refreshedAccountIds()).toEqual(["broadcaster", "alerts-user"]);
  });

  test("refreshes AlveusGG once when it's both a channel and the alerts user", async () => {
    mockPrisma.twitchChannel.findMany.mockResolvedValue([
      { broadcasterAccount: account("alveusgg"), moderatorAccount: null },
    ]);
    mockPrisma.account.findFirst.mockResolvedValue(account("alveusgg"));

    await refreshTwitchChannels();

    expect(mockPrisma.account.findFirst).toHaveBeenCalledWith({
      where: { provider: "twitch", providerAccountId: channels.alveusgg.id },
    });
    expect(refreshedAccountIds()).toEqual(["alveusgg"]);
  });
});
