import { TRPCError } from "@trpc/server";
import type { NextApiResponse } from "next";

import { Prisma, prisma } from "@alveusgg/database";

import { env } from "@/env";

import { logWishlistDonationToNeon } from "@/server/apis/neon-crm";
import { sendAlertChatMessage } from "@/server/db/twitch-channels";
import {
  checkAndFixUploadedImageFileStorageObject,
  copyFileStorageObject,
  deleteFileStorageObject,
  getViewUrlForFileStorageObjectKey,
} from "@/server/utils/file-storage";
import { captureException } from "@/server/utils/sentry";

import {
  notifyWishlistDonation,
  notifyWishlistItemFunded,
  notifyWishlistItemNeedsTarget,
  notifyWishlistPaymentIssue,
} from "@/utils/discord";
import { getShortBaseUrl } from "@/utils/short-url";
import {
  type PAYMENT_ISSUE_STATUSES,
  formatPrice,
  getPartialTargetCents,
  parsePriceCents,
} from "@/utils/wishlist";

export const wishlistImageUploadPrefix = "wishlist/";

export function getWishlistItemImageUrl(
  fileStorageObject: { key: string } | null,
) {
  return fileStorageObject
    ? String(getViewUrlForFileStorageObjectKey(fileStorageObject.key))
    : null;
}

const publicItemWhere = { status: { not: "ARCHIVED" } } as const;

/**
 * Everything the public wishlist page shows. The three queries run in
 * parallel, since loading categories and images as relations of the items
 * waits for the items first, adding a database round trip.
 */
export async function getPublicWishlist() {
  const [items, categories, images] = await Promise.all([
    // Explicit select: `notes` is admin-only and must never reach the
    // public API, even if new internal-only columns get added later.
    prisma.wishlistItem.findMany({
      where: publicItemWhere,
      select: {
        id: true,
        title: true,
        description: true,
        fileStorageObjectId: true,
        itemType: true,
        url: true,
        price: true,
        quantity: true,
        quantityFulfilled: true,
        goalAmountCents: true,
        raisedAmountCents: true,
        allowPartialDonations: true,
        priority: true,
        status: true,
        sortOrder: true,
        categoryId: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: [
        { sortOrder: "asc" },
        { priority: "desc" },
        { createdAt: "desc" },
      ],
    }),
    // Includes archived categories, so their items keep the category badge
    prisma.wishlistCategory.findMany({
      where: { items: { some: publicItemWhere } },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        archivedAt: true,
        _count: { select: { items: { where: publicItemWhere } } },
      },
    }),
    prisma.fileStorageObject.findMany({
      where: { wishlistItem: { is: publicItemWhere } },
      select: { id: true, key: true },
    }),
  ]);

  const categoriesById = new Map(
    categories.map(({ id, name, slug }) => [id, { id, name, slug }]),
  );
  const imagesById = new Map(images.map((image) => [image.id, image]));

  return {
    // Resolved here, so clients get a single image URL and no storage keys
    items: items.map(({ fileStorageObjectId, ...item }) => ({
      ...item,
      category:
        (item.categoryId && categoriesById.get(item.categoryId)) || null,
      imageUrl: getWishlistItemImageUrl(
        (fileStorageObjectId && imagesById.get(fileStorageObjectId)) || null,
      ),
    })),
    // Archived categories are not offered as filters
    categories: categories
      .filter((category) => category.archivedAt === null)
      .map(({ archivedAt: _, ...category }) => category),
  };
}

export type PublicWishlist = Awaited<ReturnType<typeof getPublicWishlist>>;

/**
 * Regenerates the public wishlist page after its items or categories change.
 * The change is already saved, so a failure is only reported, and the page
 * catches up with the next change or its hourly regeneration.
 */
export async function revalidateWishlistPage(res: NextApiResponse) {
  try {
    await res.revalidate("/wishlist");
  } catch (err) {
    console.error("Failed to revalidate /wishlist", err);
    captureException(err);
  }
}

// Checks that an upload is a valid wishlist image before it is linked to an item
async function checkWishlistImageUpload(fileStorageObjectId: string) {
  const fileStorageObject = await prisma.fileStorageObject.findUnique({
    where: { id: fileStorageObjectId },
    select: { prefix: true },
  });
  // Only wishlist uploads, so an item can never take over another feature's file
  if (fileStorageObject?.prefix !== wishlistImageUploadPrefix) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Image upload not found",
    });
  }

  const { error } =
    await checkAndFixUploadedImageFileStorageObject(fileStorageObjectId);
  if (error) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Error checking image upload: ${error}`,
    });
  }
}

/**
 * An image belongs to one item, so an image another item already uses is
 * copied. Returns the ID of the image to link. Like a new upload, the copy
 * expires unless it is saved with an item.
 */
export async function copyWishlistImageIfLinked(fileStorageObjectId: string) {
  const linked = await prisma.fileStorageObject.findFirst({
    where: {
      id: fileStorageObjectId,
      prefix: wishlistImageUploadPrefix,
      wishlistItem: { isNot: null },
    },
  });
  if (!linked) return fileStorageObjectId;

  const copy = await copyFileStorageObject(linked);
  return copy.id;
}

// Checks a new upload, then saves the item that links it. The check clears the
// upload's expiry, so if the save fails the upload is expired again, and the
// scheduled file storage cleanup deletes it unless an item links it by then.
export async function saveWithWishlistImageUpload<T>(
  fileStorageObjectId: string | null | undefined,
  save: () => Promise<T>,
) {
  if (!fileStorageObjectId) return save();

  await checkWishlistImageUpload(fileStorageObjectId);
  try {
    return await save();
  } catch (err) {
    try {
      await prisma.fileStorageObject.updateMany({
        where: { id: fileStorageObjectId, wishlistItem: { is: null } },
        data: { expiresAt: new Date() },
      });
    } catch (expireErr) {
      console.error(
        `Failed to expire unlinked wishlist image ${fileStorageObjectId}:`,
        expireErr,
      );
    }
    throw err;
  }
}

// Deletes an image that is no longer linked to an item. The item change is
// already saved, so a failed deletion only marks the object as expired, and
// the scheduled file storage cleanup deletes it later.
export async function deleteWishlistImage(fileStorageObjectId: string) {
  try {
    await deleteFileStorageObject(fileStorageObjectId);
  } catch (err) {
    console.error(
      `Failed to delete wishlist image ${fileStorageObjectId}, leaving it to the cleanup:`,
      err,
    );
    await prisma.fileStorageObject.update({
      where: { id: fileStorageObjectId },
      data: { expiresAt: new Date() },
    });
  }
}

// Splits a capture into the item's credit and the excess over its remaining
// balance. `raisedAfterCents` is the total after incrementing by the full amount.
export function capCreditToRemaining({
  amountCents,
  raisedAfterCents,
  goalCents,
}: {
  amountCents: number;
  raisedAfterCents: number;
  goalCents: number;
}) {
  const raisedBeforeCents = raisedAfterCents - amountCents;
  const remainingCents = Math.max(0, goalCents - raisedBeforeCents);
  const creditedCents = Math.min(amountCents, remainingCents);
  const raisedCents = raisedBeforeCents + creditedCents;

  return {
    creditedCents,
    excessCents: amountCents - creditedCents,
    raisedCents,
    isFunded: raisedCents >= goalCents,
    // Only the donation that crosses the target reports it, so the funded
    // alert is sent once
    justFunded: raisedBeforeCents < goalCents && raisedCents >= goalCents,
  };
}

/**
 * Identifiers for raw conditional UPDATEs on donation orders. Prisma's own
 * update and updateMany select the matching ids first under relationMode
 * "prisma", so overlapping calls both report success.
 * Compose these fragments with Prisma.sql to inline the identifiers before
 * execution and keep the data values bound as parameters.
 *
 * TODO: Switch to `updateMany` with the conditions in `where` once Prisma keeps
 * them in the UPDATE and returns its affected row count:
 * https://github.com/prisma/orm/issues/30758
 */
const donationOrderSql = () => {
  const quoteIdentifier = (name: string) =>
    Prisma.raw(`\`${name.replaceAll("`", "``")}\``);
  const fields = prisma.wishlistDonationOrder.fields;
  return {
    // Raw SQL uses the table name from WishlistDonationOrder's @@map.
    table: quoteIdentifier("wishlist_donation_orders"),
    id: quoteIdentifier(fields.id.name),
    status: quoteIdentifier(fields.status.name),
    capturedAt: quoteIdentifier(fields.capturedAt.name),
    paypalTransactionId: quoteIdentifier(fields.paypalTransactionId.name),
    capturedAmount: quoteIdentifier(fields.capturedAmount.name),
    updatedAt: quoteIdentifier(fields.updatedAt.name),
  };
};

// Thanks the donor in the chat of each channel with wishlist alerts turned on
// in the Twitch admin, like the pixel unlock messages. Only the name the donor gave is shown, since
// the form says it may be on stream.
async function sendWishlistDonationChatMessages({
  donorName,
  amountCents,
  itemTitle,
}: {
  donorName: string | null;
  amountCents: number;
  itemTitle: string;
}) {
  const chatChannels = await prisma.twitchChannelChatAlert.findMany({
    where: { alert: "WISHLIST_DONATION" },
    select: { channelId: true },
  });
  if (chatChannels.length === 0) return;

  const name = donorName?.replace(/\s+/g, " ").trim() || "Anonymous";
  const message = `alveusLove ${name} donated ${formatPrice(amountCents)} towards ${itemTitle}! ${getShortBaseUrl()}/wishlist`;
  await Promise.all(
    chatChannels.map(async ({ channelId }) => {
      try {
        await sendAlertChatMessage(channelId, message);
      } catch (err) {
        console.error(
          `Twitch chat message in channel ${channelId} failed (non-fatal):`,
          err,
        );
        captureException(err, { tags: { "twitch.channel": channelId } });
      }
    }),
  );
}

export type WishlistCapture = {
  paypalOrderId: string;
  captureId: string;
  amount: number;
  payerEmail: string | null;
  payerName: string | null;
};

/**
 * Applies a completed PayPal capture to its wishlist item, then notifies
 * Discord and logs the donation in Neon. Both the capture mutation and the
 * PayPal webhook call this, so it is idempotent per order and capture ID.
 */
export async function recordWishlistCapture(capture: WishlistCapture) {
  const amountCents = Math.round(capture.amount * 100);
  const capturedAt = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.wishlistDonationOrder.findUnique({
      where: { paypalOrderId: capture.paypalOrderId },
      include: { wishlistItem: true },
    });
    if (!order) return { status: "not_found" } as const;

    // Claim the order in one conditional UPDATE, so when the capture call,
    // the webhook, or a webhook retry overlap, exactly one of them applies
    // the donation. Only pending orders are claimed, never denied, refunded
    // or reversed ones.
    const col = donationOrderSql();
    const claimed = await tx.$executeRaw(Prisma.sql`
      UPDATE ${col.table}
      SET ${col.status} = 'CAPTURED',
        ${col.capturedAt} = ${capturedAt},
        ${col.paypalTransactionId} = ${capture.captureId},
        ${col.capturedAmount} = ${capture.amount},
        ${col.updatedAt} = ${capturedAt}
      WHERE ${col.id} = ${order.id}
        AND ${col.status} = 'PENDING'
        AND ${col.paypalTransactionId} IS NULL`);
    if (claimed === 0) return { status: "duplicate", order } as const;

    const item = order.wishlistItem;
    const partialTargetCents = item.allowPartialDonations
      ? getPartialTargetCents(item)
      : null;

    if (partialTargetCents != null) {
      // The atomic increment locks the item row until this transaction
      // commits, so a simultaneous capture waits here and then sees this
      // donation in its total. That lets each capture cap its own credit at
      // the remaining balance, and two donors can never overfund the item.
      const afterIncrement = await tx.wishlistItem.update({
        where: { id: item.id },
        data: { raisedAmountCents: { increment: amountCents } },
      });
      const credit = capCreditToRemaining({
        amountCents,
        raisedAfterCents: afterIncrement.raisedAmountCents,
        goalCents: partialTargetCents,
      });

      await tx.wishlistItem.update({
        where: { id: item.id },
        data: {
          raisedAmountCents: { decrement: credit.excessCents },
          ...(credit.isFunded
            ? {
                status: "FULFILLED",
                ...(item.itemType === "PRODUCT"
                  ? { quantityFulfilled: afterIncrement.quantity }
                  : {}),
              }
            : credit.raisedCents > 0
              ? { status: "PARTIALLY_FULFILLED" }
              : {}),
        },
      });

      // The excess is still a valid donation, kept as a general wishlist gift
      if (credit.excessCents > 0) {
        await tx.wishlistDonationOrder.update({
          where: { id: order.id },
          data: { excessAmount: credit.excessCents / 100 },
        });
      }

      return {
        status: "captured",
        order,
        excessAmount: credit.excessCents / 100,
        justFunded: credit.justFunded,
        needsTarget: false,
      } as const;
    }

    // Both branches use an atomic `increment` (`UPDATE ... SET x = x + n`),
    // so two donations completing at the same moment can never overwrite
    // each other's contribution.
    if (item.itemType === "GOAL") {
      const afterIncrement = await tx.wishlistItem.update({
        where: { id: item.id },
        data: { raisedAmountCents: { increment: amountCents } },
      });
      const isFullyFunded =
        afterIncrement.raisedAmountCents >=
        (afterIncrement.goalAmountCents ?? Infinity);
      await tx.wishlistItem.update({
        where: { id: item.id },
        data: {
          status: isFullyFunded
            ? "FULFILLED"
            : afterIncrement.raisedAmountCents > 0
              ? "PARTIALLY_FULFILLED"
              : afterIncrement.status,
        },
      });
    } else {
      // PRODUCT items accumulate dollars toward each unit's price, so a $1
      // donation on a $500 item does not count as one whole unit funded.
      const priceCents = parsePriceCents(item.price);
      const afterIncrement = await tx.wishlistItem.update({
        where: { id: item.id },
        data: { raisedAmountCents: { increment: amountCents } },
      });
      const newQuantityFulfilled = priceCents
        ? Math.min(
            Math.floor(afterIncrement.raisedAmountCents / priceCents),
            afterIncrement.quantity,
          )
        : afterIncrement.quantityFulfilled;
      await tx.wishlistItem.update({
        where: { id: item.id },
        data: {
          quantityFulfilled: newQuantityFulfilled,
          status:
            newQuantityFulfilled >= afterIncrement.quantity
              ? "FULFILLED"
              : newQuantityFulfilled > 0
                ? "PARTIALLY_FULFILLED"
                : afterIncrement.status,
        },
      });
    }

    return {
      status: "captured",
      order,
      excessAmount: 0,
      justFunded: false,
      needsTarget: item.allowPartialDonations,
    } as const;
  });

  if (result.status !== "captured") return result;
  const { order } = result;

  // Awaited so a serverless function cannot end before the alert is sent
  try {
    await notifyWishlistDonation({
      webhookUrl: env.DISCORD_WISHLIST_WEBHOOK_URL,
      itemTitle: order.wishlistItem.title,
      amount: capture.amount,
      donorName: order.donorName,
      donorMessage: order.donorMessage,
    });
  } catch (err) {
    console.error("Discord notify failed (non-fatal):", err);
    captureException(err);
  }

  if (result.justFunded) {
    try {
      await notifyWishlistItemFunded({
        webhookUrl: env.DISCORD_WISHLIST_WEBHOOK_URL,
        itemTitle: order.wishlistItem.title,
      });
    } catch (err) {
      console.error("Discord funded alert failed (non-fatal):", err);
      captureException(err);
    }
  }

  // Credited in full without a cap, so staff check the item
  if (result.needsTarget) {
    try {
      await notifyWishlistItemNeedsTarget({
        webhookUrl: env.DISCORD_WISHLIST_WEBHOOK_URL,
        itemTitle: order.wishlistItem.title,
        paypalOrderId: order.paypalOrderId,
        amount: capture.amount,
      });
    } catch (err) {
      console.error("Discord target alert failed (non-fatal):", err);
      captureException(err);
    }
  }

  try {
    await sendWishlistDonationChatMessages({
      donorName: order.donorName,
      amountCents,
      itemTitle: order.wishlistItem.title,
    });
  } catch (err) {
    console.error("Twitch chat messages failed (non-fatal):", err);
    captureException(err);
  }

  // A Neon failure is logged and never fails or rolls back the donation.
  try {
    const neonDonationId = await logWishlistDonationToNeon({
      captureId: capture.captureId,
      capturedAt,
      amount: capture.amount,
      excessAmount: result.excessAmount,
      email: capture.payerEmail ?? order.donorEmail,
      name: capture.payerName ?? order.donorName,
      itemId: order.wishlistItem.id,
      itemTitle: order.wishlistItem.title,
    });
    if (neonDonationId) {
      await prisma.wishlistDonationOrder.update({
        where: { id: order.id },
        data: { neonDonationId },
      });
    }
  } catch (err) {
    console.error(
      `Neon CRM log failed for PayPal capture ${capture.captureId} (donation still recorded):`,
      err,
    );
    // The donation has to be added to Neon by hand
    captureException(err, { tags: { "paypal.capture": capture.captureId } });
  }

  return result;
}

export type WishlistPaymentIssueStatus =
  (typeof PAYMENT_ISSUE_STATUSES)[number];

export type WishlistPaymentIssue = {
  captureId: string;
  paypalOrderId: string | null;
  status: WishlistPaymentIssueStatus;
  amount: number | null;
};

/**
 * Marks the order of a denied, refunded or reversed capture and tells staff.
 * The item keeps its credit, since it may already have been bought. A
 * capture may not be recorded yet, so the order is also matched by order ID,
 * and a later capture claim skips the order since it is no longer pending.
 */
export async function recordWishlistPaymentIssue(issue: WishlistPaymentIssue) {
  const order = await prisma.wishlistDonationOrder.findFirst({
    where: {
      OR: [
        { paypalTransactionId: issue.captureId },
        ...(issue.paypalOrderId
          ? [{ paypalOrderId: issue.paypalOrderId }]
          : []),
      ],
    },
    include: { wishlistItem: { select: { title: true } } },
  });
  if (!order) return { status: "not_found" } as const;

  // One conditional UPDATE, so a repeated or overlapping delivery of the
  // same event alerts staff once
  const col = donationOrderSql();
  const updated = await prisma.$executeRaw(Prisma.sql`
    UPDATE ${col.table}
    SET ${col.status} = ${issue.status}, ${col.updatedAt} = ${new Date()}
    WHERE ${col.id} = ${order.id} AND ${col.status} <> ${issue.status}`);
  if (updated === 0) return { status: "duplicate", order } as const;

  try {
    await notifyWishlistPaymentIssue({
      webhookUrl: env.DISCORD_WISHLIST_WEBHOOK_URL,
      itemTitle: order.wishlistItem.title,
      status: issue.status,
      amount: issue.amount ?? order.capturedAmount ?? order.amount,
      donorName: order.donorName,
      // Only the capture claim sets the transaction ID
      wasCredited: order.paypalTransactionId != null,
      paypalOrderId: order.paypalOrderId,
      captureId: issue.captureId,
      neonDonationId: order.neonDonationId,
    });
  } catch (err) {
    console.error("Discord payment issue alert failed (non-fatal):", err);
    captureException(err);
  }

  return { status: "updated", order } as const;
}
