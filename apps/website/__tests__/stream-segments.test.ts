import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  getCurrentVodTimestampUrl,
  updateChannelInformation,
} from "@/server/apis/twitch";
import {
  startStreamSegment,
  streamSegmentSchema,
} from "@/server/db/stream-segments";

import { getSegmentStreamTitle } from "@/data/stream-segments";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: { streamSegmentChannel: { findFirst: vi.fn() } },
}));

vi.mock("@/env", () => ({ env: {} }));
vi.mock("@alveusgg/database", () => ({ prisma: mockPrisma }));
vi.mock("@/server/apis/twitch", () => ({
  getCurrentVodTimestampUrl: vi.fn(),
  updateChannelInformation: vi.fn(),
}));
vi.mock("@/server/utils/file-storage", () => ({}));
vi.mock("@/server/utils/sentry", () => ({ captureException: vi.fn() }));

const segment = {
  id: "segment",
  title: "Animal Care Chats",
  description: "Join animal care staff.",
  imageUrl: "https://files.example.test/animalcarechats.png",
  categoryId: "509658",
  categoryName: "Just Chatting",
  sendNotification: true,
};

const mockSegment = ({ token = "token" as string | null, ...data } = {}) =>
  mockPrisma.streamSegmentChannel.findFirst.mockResolvedValue({
    segment: { ...segment, ...data },
    channel: {
      segmentTitlePrefix: null,
      segmentTitleSuffix: "!alveus !schedule",
      broadcasterAccount: { access_token: token },
    },
  });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(getCurrentVodTimestampUrl).mockResolvedValue(
    "https://www.twitch.tv/videos/1?t=1h0m0s",
  );
});

afterEach(() => {
  vi.resetAllMocks();
});

describe("startStreamSegment", () => {
  test("updates the channel and returns the notification to queue", async () => {
    mockSegment();

    await expect(
      startStreamSegment("!SetAnimalCareChats", "channel"),
    ).resolves.toEqual({
      categoryName: "Just Chatting",
      isChannelUpdated: true,
      sendNotification: true,
      notification: {
        title: "Animal Care Chats",
        text: "Live Now - Join animal care staff.",
        imageUrl: segment.imageUrl,
        vodUrl: "https://www.twitch.tv/videos/1?t=1h0m0s",
      },
    });
    expect(mockPrisma.streamSegmentChannel.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          channelId: "channel",
          segment: { commands: { some: { name: "setanimalcarechats" } } },
        },
      }),
    );
    expect(updateChannelInformation).toHaveBeenCalledWith("token", "channel", {
      title: "Animal Care Chats | !alveus !schedule",
      categoryId: "509658",
    });
  });

  test("still returns the notification when Twitch fails", async () => {
    mockSegment();
    vi.mocked(updateChannelInformation).mockRejectedValue(new Error("401"));
    vi.mocked(getCurrentVodTimestampUrl).mockRejectedValue(new Error("500"));

    await expect(startStreamSegment("cmd", "channel")).resolves.toMatchObject({
      isChannelUpdated: false,
      notification: { title: "Animal Care Chats", vodUrl: undefined },
    });
  });

  test("reports the channel as not updated without a broadcaster token", async () => {
    mockSegment({ token: null });

    await expect(startStreamSegment("cmd", "channel")).resolves.toMatchObject({
      isChannelUpdated: false,
    });
    expect(updateChannelInformation).not.toHaveBeenCalled();
  });

  test("rejects commands that aren't set up for the channel", async () => {
    mockPrisma.streamSegmentChannel.findFirst.mockResolvedValue(null);

    await expect(startStreamSegment("cmd", "channel")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("getSegmentStreamTitle", () => {
  test("leaves out the suffix when the title would be too long for Twitch", () => {
    expect(
      getSegmentStreamTitle({
        title: "a".repeat(100),
        prefix: "LIVE",
        suffix: "b".repeat(50),
      }),
    ).toBe(`LIVE ${"a".repeat(100)}`);
  });
});

describe("streamSegmentSchema", () => {
  const command = streamSegmentSchema.shape.command;

  test("normalizes commands", () => {
    expect(command.parse(" !SetEvan ")).toBe("setevan");
  });

  test.each(["notify", "ggv", "ptzload", "set evan"])(
    "rejects %s as a command",
    (name) => {
      expect(command.safeParse(name).success).toBe(false);
    },
  );
});
