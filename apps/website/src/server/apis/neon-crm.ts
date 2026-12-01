import {
  PAYPAL_TENDER_TYPE,
  WISHLIST_CAMPAIGN_ID,
  createDonation,
  findOrCreateAccount,
  formatDateInTimezone,
  getWishlistCampaignId,
  parseWishlistCampaignCategories,
} from "@alveusgg/neon-crm-api";

import { prisma } from "@alveusgg/database";

import { env } from "@/env";

import { DATETIME_ALVEUS_ZONE } from "@/utils/timezone";

// Neon CRM API access for logging donations, using the same variables as the
// donations worker. Local dev and CI run without them, so Neon is skipped.
export function getNeonCrmOptions() {
  if (!env.NEON_CRM_API_KEY) return null;

  return {
    baseUrl: env.NEON_CRM_BASE_URL,
    apiKey: env.NEON_CRM_API_KEY,
    organizationId: env.NEON_CRM_ORG_ID,
    localTimezone: DATETIME_ALVEUS_ZONE,
  };
}

const describeError = (result: { errorType: string; error: unknown }) =>
  `${result.errorType}: ${result.error instanceof Error ? result.error.message : String(result.error)}`;

/** Maps category slugs to extra Neon campaigns, empty when the value is invalid. */
export function getWishlistCampaignCategories() {
  try {
    return parseWishlistCampaignCategories(
      env.WISHLIST_ADDITIONAL_CAMPAIGN_CATEGORIES,
    );
  } catch (err) {
    console.warn(
      "Invalid WISHLIST_ADDITIONAL_CAMPAIGN_CATEGORIES, using the default wishlist campaign:",
      err,
    );
    return new Map<string, string>();
  }
}

/** Never throws, so a Neon problem cannot fail a donation. */
export async function getWishlistItemCampaignId(itemId: string) {
  const campaigns = getWishlistCampaignCategories();
  if (campaigns.size === 0) return WISHLIST_CAMPAIGN_ID;

  try {
    const item = await prisma.wishlistItem.findUnique({
      where: { id: itemId },
      select: {
        categoryId: true,
        category: { select: { slug: true, archivedAt: true } },
      },
    });
    if (!item?.categoryId) return WISHLIST_CAMPAIGN_ID;
    if (!item.category || item.category.archivedAt) {
      console.warn(
        `Wishlist item ${itemId} has a missing or archived category, using the default Neon campaign`,
      );
      return WISHLIST_CAMPAIGN_ID;
    }
    return getWishlistCampaignId(item.category.slug, campaigns);
  } catch (err) {
    console.warn(
      `Could not load the category of wishlist item ${itemId}, using the default Neon campaign:`,
      err,
    );
    return WISHLIST_CAMPAIGN_ID;
  }
}

export type WishlistNeonDonation = {
  captureId: string;
  capturedAt: Date;
  amount: number;
  excessAmount: number;
  email: string | null;
  name: string | null;
  itemId: string;
  itemTitle: string;
};

/**
 * Logs a captured wishlist donation in Neon and returns the Neon donation id,
 * or null when Neon is skipped. Throws when Neon rejects the request.
 */
export async function logWishlistDonationToNeon(
  donation: WishlistNeonDonation,
) {
  const options = getNeonCrmOptions();
  if (!options) {
    console.warn(
      "Neon CRM is not configured (NEON_CRM_API_KEY), skipping wishlist donation log",
    );
    return null;
  }

  if (!donation.email) {
    console.warn(
      `No donor email for PayPal capture ${donation.captureId}, skipping Neon CRM log`,
    );
    return null;
  }

  const account = await findOrCreateAccount(options, {
    email: donation.email,
    name: donation.name,
  });
  if (!account.ok) {
    throw new Error(`Neon account lookup failed (${describeError(account)})`);
  }

  const capturedDate = formatDateInTimezone(
    donation.capturedAt,
    options.localTimezone,
  );
  // Includes any excess over the item's target
  const campaignId = await getWishlistItemCampaignId(donation.itemId);
  // The monthly PayPal import skips transactions with this capture ID.
  const captureNote = `PayPal capture ID: ${donation.captureId} (Wishlist: ${donation.itemTitle})`;
  const note =
    donation.excessAmount > 0
      ? `${captureNote}. Item credit $${(donation.amount - donation.excessAmount).toFixed(2)}, general operations $${donation.excessAmount.toFixed(2)}.`
      : captureNote;
  const created = await createDonation(options, {
    accountId: account.data.id,
    amount: donation.amount,
    date: capturedDate,
    // The donations worker skips the wishlist campaigns, so no pixels are awarded
    campaign: { id: campaignId },
    payments: [
      {
        amount: donation.amount,
        tenderType: PAYPAL_TENDER_TYPE,
        paymentStatus: "Succeeded",
        receivedDate: capturedDate,
        note,
      },
    ],
  });
  if (!created.ok) {
    throw new Error(
      `Neon donation creation failed (${describeError(created)})`,
    );
  }

  return created.data.id;
}
