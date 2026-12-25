import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { sendAlertChatMessage } from "@/server/db/twitch-channels";
import type { Context } from "@/server/trpc/context";
import { donationsRouter } from "@/server/trpc/router/donations";
import { captureException } from "@/server/utils/sentry";

const { mockPrisma, background } = vi.hoisted(() => ({
  mockPrisma: { twitchChannelChatAlert: { findMany: vi.fn() } },
  background: [] as Promise<unknown>[],
}));

vi.mock("@/env", () => ({
  env: {
    NEXT_PUBLIC_BASE_URL: "https://alveus.example.test",
    TRPC_API_SHARED_KEY: [{ label: "worker", key: "test-key" }],
  },
}));
vi.mock("@alveusgg/database", () => ({ prisma: mockPrisma }));
vi.mock("@vercel/functions", () => ({
  waitUntil: (promise: Promise<unknown>) => background.push(promise),
}));
vi.mock("@/server/db/donations", () => ({ createPixels: vi.fn() }));
vi.mock("@/server/db/twitch-channels", () => ({
  sendAlertChatMessage: vi.fn(() => Promise.resolve()),
}));
vi.mock("@/server/utils/auth", () => ({}));
// Only its input schema is used, but it imports the full app router
vi.mock("@/components/institute/EditExternalPixels", async () => ({
  externalVerificationSchema: (await import("zod")).z.any(),
}));
vi.mock("@/server/utils/sentry", () => ({ captureException: vi.fn() }));

const caller = donationsRouter.createCaller({
  getSession: async () => null,
  req: { headers: { authorization: "ApiKey test-key" } },
} as unknown as Context);

const pixel = (
  id: string,
  identifier: string,
  twitchBroadcasterId?: string,
) => ({
  id,
  muralId: "mural",
  donationId: `donation-${identifier}`,
  receivedAt: new Date("2026-12-25T12:00:00Z"),
  identifier,
  email: null,
  column: 0,
  row: 0,
  metadata: { twitchBroadcasterId },
});

const createPixels = async (pixels: ReturnType<typeof pixel>[]) => {
  await caller.createPixels({ pixels });
  await Promise.all(background);
};

const enableAlertsFor = (...channelIds: string[]) =>
  mockPrisma.twitchChannelChatAlert.findMany.mockResolvedValue(
    channelIds.map((channelId) => ({ channelId })),
  );

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  background.length = 0;
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("pixel chat alerts", () => {
  test("posts nothing when no channel has pixel alerts turned on", async () => {
    enableAlertsFor();

    await createPixels([pixel("1", "Donor")]);

    expect(sendAlertChatMessage).not.toHaveBeenCalled();
  });

  test("posts one message per donor in each channel with alerts on", async () => {
    enableAlertsFor("channel-a", "channel-b");

    await createPixels([
      pixel("1", "Donor"),
      pixel("2", "Donor"),
      pixel("3", "@other"),
    ]);

    expect(mockPrisma.twitchChannelChatAlert.findMany).toHaveBeenCalledWith({
      where: { alert: "PIXEL_UNLOCK" },
      select: { channelId: true },
    });
    const donor =
      "alveusLove Donor has unlocked 2 pixels! https://alveus.example.test/pixels?s=Donor";
    const other =
      "alveusLove @other has unlocked 1 pixel! https://alveus.example.test/pixels?s=@other";
    expect(vi.mocked(sendAlertChatMessage).mock.calls).toEqual([
      ["channel-a", donor],
      ["channel-a", other],
      ["channel-b", donor],
      ["channel-b", other],
    ]);
  });

  test("keeps charity drive pixels to that channel, if it has alerts on", async () => {
    enableAlertsFor("channel-a", "channel-b");

    await createPixels([
      pixel("1", "Donor", "channel-b"),
      pixel("2", "Other", "channel-off"),
    ]);

    expect(vi.mocked(sendAlertChatMessage).mock.calls).toEqual([
      ["channel-b", expect.stringContaining("Donor has unlocked 1 pixel!")],
    ]);
  });

  test("still posts in the other channels when one fails", async () => {
    enableAlertsFor("channel-a", "channel-b");
    vi.mocked(sendAlertChatMessage).mockRejectedValueOnce(new Error("nope"));

    await createPixels([pixel("1", "Donor")]);

    expect(sendAlertChatMessage).toHaveBeenLastCalledWith(
      "channel-b",
      expect.any(String),
    );
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
      tags: { "twitch.channel": "channel-a" },
    });
  });
});
