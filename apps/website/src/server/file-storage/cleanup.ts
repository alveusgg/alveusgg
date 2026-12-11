import { prisma } from "@alveusgg/database";

import { deleteExpiredFileStorageObject } from "@/server/utils/file-storage";

export async function cleanupFileStorage({
  maxItems = 100,
}: {
  maxItems: number;
}) {
  const now = new Date();

  const expiredFileStorageObjects = await prisma.fileStorageObject.findMany({
    select: { id: true },
    where: {
      expiresAt: { lt: now },
      deletedAt: null,
    },
    take: maxItems,
  });

  // Spare capacity retries deletions that were claimed but did not finish.
  // This also drains objects deleted before deletion cleared their expiry,
  // without delaying newly expired uploads.
  const unfinishedDeletions =
    expiredFileStorageObjects.length < maxItems
      ? await prisma.fileStorageObject.findMany({
          select: { id: true },
          where: {
            expiresAt: { lt: now },
            deletedAt: { not: null },
          },
          take: maxItems - expiredFileStorageObjects.length,
        })
      : [];

  await Promise.allSettled(
    [...expiredFileStorageObjects, ...unfinishedDeletions].map(({ id }) =>
      deleteExpiredFileStorageObject(id, now),
    ),
  );
}
