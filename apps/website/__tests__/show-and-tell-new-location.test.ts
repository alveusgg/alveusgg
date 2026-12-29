import type { NextApiResponse } from "next";
import { beforeEach, describe, expect, test, vi } from "vitest";

import {
  approvePost,
  removeApprovalFromPost,
  updatePost,
} from "@/server/db/show-and-tell";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    $transaction: vi.fn(),
    showAndTellEntry: {
      update: vi.fn(),
      updateMany: vi.fn(),
      findFirst: vi.fn(),
      findFirstOrThrow: vi.fn(),
      findMany: vi.fn(),
      fields: { updatedAt: "updatedAt" },
    },
  },
}));

vi.mock("@alveusgg/database", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/server/utils/file-storage", () => ({
  markImageFileStorageObjectUploaded: vi.fn(),
}));

const res = { revalidate: vi.fn() } as unknown as NextApiResponse;

const withPin = (location: string) => ({ location, latitude: 1, longitude: 1 });
const austin = withPin("Austin, Texas, United States");
const orlando = withPin("Orlando, Florida, United States");
const paris = withPin("Paris, France");

type Location = {
  location: string;
  latitude: number | null;
  longitude: number | null;
};

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.$transaction.mockResolvedValue([]);
});

describe("approvePost", () => {
  const approve = async (
    location: Location,
    { newLocation = false, others = [] as Location[] } = {},
  ) => {
    mockPrisma.showAndTellEntry.findFirst.mockResolvedValue({
      id: "entry",
      ...location,
      newLocation,
    });
    mockPrisma.showAndTellEntry.findMany.mockResolvedValue(others);
    await approvePost(res, "entry");
    return mockPrisma.showAndTellEntry.updateMany.mock.calls[0]?.[0].data
      .newLocation;
  };

  test("gives the badge to the first entry from a country", async () => {
    expect(await approve(paris)).toBe(true);
  });

  test("gives no badge to later entries from a country", async () => {
    expect(await approve(orlando, { others: [austin] })).toBe(false);
  });

  test("ignores other locations that mention the country's name", async () => {
    expect(
      await approve(withPin("Tbilisi, Georgia"), {
        others: [withPin("Atlanta, Georgia, United States")],
      }),
    ).toBe(true);
  });

  test("keeps the badge when approved again", async () => {
    expect(
      await approve(austin, { newLocation: true, others: [orlando] }),
    ).toBe(true);
  });

  test("gives no badge to entries without a map pin", async () => {
    expect(await approve({ ...paris, latitude: null, longitude: null })).toBe(
      false,
    );
  });

  test("ignores other entries without a map pin", async () => {
    expect(
      await approve(paris, {
        others: [{ ...paris, latitude: null, longitude: null }],
      }),
    ).toBe(true);
  });

  test("compares with approved entries and those keeping their badge", async () => {
    await approve(paris);

    expect(
      mockPrisma.showAndTellEntry.findMany.mock.calls[0]?.[0].where,
    ).toMatchObject({
      id: { not: "entry" },
      location: { contains: "FRANCE" },
      OR: [{ approvedAt: { gte: "updatedAt" } }, { newLocation: true }],
    });
  });
});

describe("updatePost", () => {
  const edit = async (
    from: Location,
    to: Location,
    { newLocation = false, others = [] as Location[], moderator = true } = {},
  ) => {
    const now = new Date();
    mockPrisma.showAndTellEntry.findFirstOrThrow.mockResolvedValue({
      ...from,
      updatedAt: now,
      approvedAt: now,
      attachments: [],
      newLocation,
    });
    mockPrisma.showAndTellEntry.findMany.mockResolvedValue(others);
    await updatePost(
      res,
      {
        ...to,
        id: "entry",
        displayName: "Name",
        title: "Title",
        text: "<p>Text</p>",
        volunteeringMinutes: null,
        dominantColor: null,
        pronouns: null,
        attachments: [],
      },
      moderator ? undefined : "user",
      moderator,
    );
    return mockPrisma.showAndTellEntry.update.mock.calls[0]?.[0].data
      .newLocation;
  };

  test.each([true, false])(
    "keeps the badge within the same country (moderator: %s)",
    async (moderator) => {
      expect(
        await edit(austin, orlando, {
          newLocation: true,
          others: [austin],
          moderator,
        }),
      ).toBe(true);
    },
  );

  test("gives the badge when a moderator changes to a new country", async () => {
    expect(await edit(austin, paris)).toBe(true);
  });

  test("removes the badge when a moderator changes to a country with other entries", async () => {
    expect(
      await edit(austin, paris, { newLocation: true, others: [paris] }),
    ).toBe(false);
  });

  test("waits for approval when the author changes the country", async () => {
    expect(
      await edit(austin, paris, { newLocation: true, moderator: false }),
    ).toBe(false);
  });
});

test("removeApprovalFromPost removes the badge", async () => {
  await removeApprovalFromPost(res, "entry");

  expect(
    mockPrisma.showAndTellEntry.updateMany.mock.calls[0]?.[0].data,
  ).toEqual({ approvedAt: null, newLocation: false });
});
