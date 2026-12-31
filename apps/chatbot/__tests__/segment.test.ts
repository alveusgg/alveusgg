import type { BotCommand, BotCommandContext } from "@twurple/easy-bot";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { getStreamSegmentCommands } from "@/db/stream-segments";
import { sendBotChatMessage } from "@/twitch/api";
import { createNotification } from "@/website-api/notifications";
import { startStreamSegment } from "@/website-api/stream-segments";
import { createNotificationCommands } from "@/bot/commands/notification";
import { createSegmentCommands } from "@/bot/commands/segment";

vi.mock("@/env", () => ({ env: { MODERATOR_USER_IDS: ["staff"] } }));
vi.mock("@/db/stream-segments", () => ({ getStreamSegmentCommands: vi.fn() }));
vi.mock("@/db/users", () => ({ getUserRoles: vi.fn(async () => []) }));
vi.mock("@/twitch/api", () => ({ sendBotChatMessage: vi.fn() }));
vi.mock("@/website-api", () => ({ ApiError: class extends Error {} }));
vi.mock("@/website-api/notifications", () => ({
  createNotification: vi.fn(async () => {}),
  notificationTitleMaxLength: 100,
  notificationTextMaxLength: 180,
  notificationUrlMaxLength: 191,
}));
vi.mock("@/website-api/stream-segments", () => ({
  startStreamSegment: vi.fn(),
}));

const segment = {
  categoryName: "Just Chatting",
  isChannelUpdated: true,
  sendNotification: true,
  notification: {
    title: "Animal Care Chats",
    text: "Live Now - Join animal care staff.",
    imageUrl: "https://files.example.test/animalcarechats.png",
    vodUrl: undefined,
  },
};

const commands: BotCommand[] = [
  ...(await createNotificationCommands()),
  ...(await createSegmentCommands()),
];

async function chat(
  text: string,
  { userId = "mod", channelId = "alveus" } = {},
) {
  for (const command of commands) {
    const params = command.match(text, "!");
    if (!params) continue;

    await command.execute(params, {
      broadcasterId: channelId,
      broadcasterName: channelId,
      userId,
      msg: {
        id: "message",
        channelId,
        sourceChannelId: null,
        userInfo: {
          userId,
          userName: userId,
          isMod: userId === "mod",
          isBroadcaster: false,
        },
      },
    } as unknown as BotCommandContext);
    return;
  }
}

const replies = () =>
  vi.mocked(sendBotChatMessage).mock.calls.map(([, message]) => message);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.mocked(getStreamSegmentCommands).mockResolvedValue([
    {
      name: "setanimalcarechats",
      segment: { channels: [{ channelId: "alveus" }] },
    },
  ]);
  vi.mocked(startStreamSegment).mockResolvedValue(segment);
});

afterEach(async () => {
  // Send anything still queued, and expire the cached commands
  await vi.advanceTimersByTimeAsync(60_000);
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("segment commands", () => {
  test("starts the segment and sends its notification after a minute", async () => {
    await chat("!SetAnimalCareChats");

    expect(startStreamSegment).toHaveBeenCalledWith(
      "setanimalcarechats",
      "alveus",
    );
    expect(replies()).toEqual([
      expect.stringContaining("set title to Animal Care Chats"),
      expect.stringContaining("queued notification: stream | Animal Care"),
    ]);
    expect(createNotification).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(60_000);
    expect(createNotification).toHaveBeenCalledExactlyOnceWith({
      ...segment.notification,
      tag: "stream",
      linkUrl: "https://twitch.tv/alveus",
      isPush: true,
      isDiscord: true,
    });
  });

  test("lets !notify replace the queued notification", async () => {
    await chat("!setanimalcarechats");
    await vi.advanceTimersByTimeAsync(30_000);
    await chat("!notify Custom | Text", { userId: "staff" });
    await vi.advanceTimersByTimeAsync(60_000);

    expect(createNotification).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ title: "Custom", text: "Text" }),
    );
  });

  test("keeps a notification queued while the segment was starting", async () => {
    let resolve = (_: typeof segment) => {};
    vi.mocked(startStreamSegment).mockReturnValue(
      new Promise((r) => (resolve = r)),
    );

    const starting = chat("!setanimalcarechats");
    await chat("!notify Custom | Text", { userId: "staff" });
    resolve(segment);
    await starting;
    await vi.advanceTimersByTimeAsync(60_000);

    expect(createNotification).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ title: "Custom" }),
    );
  });

  test("replies with a command to use when notifications are off", async () => {
    vi.mocked(startStreamSegment).mockResolvedValue({
      ...segment,
      sendNotification: false,
    });
    await chat("!setanimalcarechats");
    await vi.advanceTimersByTimeAsync(60_000);

    expect(replies().at(-1)).toContain(
      "!notify Animal Care Chats | Live Now - Join animal care staff. --image=",
    );
    expect(createNotification).not.toHaveBeenCalled();
  });

  test.each([
    ["viewers", "!setanimalcarechats", { userId: "viewer" }],
    ["other channels", "!setanimalcarechats", { channelId: "maya" }],
    ["other commands", "!socials", {}],
  ])("silently ignores %s", async (_, text, options) => {
    await chat(text, options);

    expect(startStreamSegment).not.toHaveBeenCalled();
    expect(sendBotChatMessage).not.toHaveBeenCalled();
  });
});
