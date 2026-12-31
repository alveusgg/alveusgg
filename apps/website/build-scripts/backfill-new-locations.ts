/**
 * Add the "New location" badge to existing Show and Tell entries.
 * Run once, after deploying the code that sets `newLocation`.
 *
 * Only lists the entries unless `--write` is passed:
 * pnpm tsx --env-file=.env.production ./build-scripts/backfill-new-locations.ts
 * pnpm tsx --env-file=.env.production ./build-scripts/backfill-new-locations.ts --write
 */
import { prisma } from "@alveusgg/database";

import { getCountry } from "../src/utils/locations";

const entries = await prisma.showAndTellEntry.findMany({
  select: { id: true, location: true, newLocation: true },
  where: {
    // Edited entries keep their badge while waiting for re-approval
    OR: [
      { approvedAt: { gte: prisma.showAndTellEntry.fields.updatedAt } },
      { newLocation: true },
    ],
    longitude: { not: null },
    latitude: { not: null },
  },
  orderBy: { createdAt: "asc" },
});

const countriesWithBadge = new Set(
  entries
    .filter((entry) => entry.newLocation)
    .map((entry) => getCountry(entry.location ?? "")),
);

// Entries are oldest first, so the first from each country gets the badge
const idsToUpdate: string[] = [];
for (const { id, location } of entries) {
  const country = getCountry(location ?? "");
  if (!country || countriesWithBadge.has(country)) continue;

  countriesWithBadge.add(country);
  idsToUpdate.push(id);
  console.log(`${id}: ${location}`);
}

console.log(`${idsToUpdate.length} entries are missing the badge`);

if (process.argv.includes("--write")) {
  const { count } = await prisma.showAndTellEntry.updateMany({
    where: { id: { in: idsToUpdate } },
    data: { newLocation: true },
  });
  console.log(`${count} entries updated`);
}

await prisma.$disconnect();
