import { DateTime } from "luxon";
import { motion } from "motion/react";
import type { ReactNode } from "react";

import { type TwitchSubscriptionDonation } from "@alveusgg/donations-core";

import type { DonationFeed } from "@/server/trpc/router/donations";

import { classes } from "@/utils/classes";
import { type DateTimeOptions } from "@/utils/datetime";

import { useTimestamp } from "@/hooks/timestamp";

import DonationProviderIcon from "@/components/shared/DonationProviderIcon";

import IconCheck from "@/icons/IconCheck";
import IconPhoto from "@/icons/IconPhoto";

const currencyFormatter = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "USD",
  unitDisplay: "narrow",
  currencyDisplay: "narrowSymbol",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const formatTwitchSubTier = (tier?: string) => {
  if (tier === "1000") return 1;
  if (tier === "2000") return 2;
  if (tier === "3000") return 3;
  return "";
};

const formatTwitchSub = (
  metadata: TwitchSubscriptionDonation["providerMetadata"],
) => {
  if (!metadata?.twitchSubscription) return null;

  const formattedTier = formatTwitchSubTier(metadata.twitchSubscription.tier);

  if (metadata.twitchSubscription.type === "gift") {
    return metadata.twitchSubscription.total != null
      ? `Gifted ${metadata.twitchSubscription.total}× Tier ${formattedTier}`
      : `Gifted · Tier ${formattedTier}`;
  } else if (metadata.twitchSubscription.type === "resubscription") {
    if (
      metadata.twitchSubscription.durationMonths &&
      metadata.twitchSubscription.durationMonths > 1 &&
      metadata.twitchSubscription.cumulativeMonths &&
      metadata.twitchSubscription.cumulativeMonths > 0
    ) {
      return `Resub · Tier ${formattedTier} · +${metadata.twitchSubscription.durationMonths} mo (${metadata.twitchSubscription.cumulativeMonths} total)`;
    } else if (
      metadata.twitchSubscription.cumulativeMonths &&
      metadata.twitchSubscription.cumulativeMonths > 0
    ) {
      return `Resub · Tier ${formattedTier} (${metadata.twitchSubscription.cumulativeMonths} mo)`;
    } else {
      return `Resub · Tier ${formattedTier}`;
    }
  } else {
    return `New · Tier ${formattedTier}`;
  }
};

const formatDonationAmount = (amount: number) =>
  currencyFormatter.format(Math.round(amount / 100));

const timeAgo = (
  date: Date,
  { zone = "UTC" }: Partial<DateTimeOptions> = {},
) => {
  const now = DateTime.now().setZone(zone ?? undefined);
  const dt = DateTime.fromJSDate(date).setZone(zone ?? undefined);

  const diff = now
    .diff(dt, ["years", "months", "days", "hours", "minutes", "seconds"])
    .toObject();

  if (diff.years && diff.years >= 1) return `${Math.floor(diff.years)}y`;
  if (diff.days && diff.days >= 1) return `${Math.floor(diff.days)}d`;
  if (diff.hours && diff.hours >= 1) return `${Math.floor(diff.hours)}h`;
  if (diff.minutes && diff.minutes >= 1) return `${Math.floor(diff.minutes)}m`;
  const seconds = Math.floor(diff.seconds ?? 0);
  return seconds < 20 ? "now" : `${seconds}s`;
};

type Donation = DonationFeed[number];

function Badge({
  icon,
  children,
  className,
}: {
  icon: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={classes(
        "flex flex-row items-center gap-1 rounded-lg px-1 py-0.5 text-sm text-white",
        className,
      )}
    >
      <div className="shrink-0">{icon}</div>
      <div>{children}</div>
    </div>
  );
}

function DonationFeedItem({
  donation,
  odd,
  lastSeen,
  setLastSeen,
}: {
  donation: Donation;
  lastSeen: Date | null;
  setLastSeen: (date: Date | null) => void;
  odd: boolean;
}) {
  const renderTime = useTimestamp(10_000);
  const timeDiff = renderTime - donation.donatedAt.getTime();
  const isNow = timeDiff < 60 * 1000; // 1 minutes
  const isRecent = timeDiff < 10 * 60 * 1000; // 10 minutes

  const timeFormatted = timeAgo(donation.donatedAt);

  return (
    <motion.div
      key={donation.id}
      className={classes(
        "border-b border-gray/50 px-2 py-1",
        isNow && "text-red-800 dark:text-red-200",
        !isNow && isRecent && "text-red-900 dark:text-red-300",
      )}
      initial={
        isNow
          ? {
              backgroundColor: odd
                ? "rgba(0, 0, 100, 0.2)"
                : "rgba(50, 50, 100, 0.2)",
            }
          : false
      }
      animate={{
        backgroundColor: odd ? "rgba(0, 0, 0, 0.1)" : "rgba(0, 0, 0, 0)",
      }}
      transition={{
        duration: 10,
      }}
    >
      <div className="flex flex-row items-center gap-1">
        <button
          className="w-6"
          onClick={() => setLastSeen(donation.donatedAt)}
          title="Mark as seen"
        >
          {lastSeen !== null && donation.donatedAt <= lastSeen ? (
            <IconCheck />
          ) : (
            "·"
          )}
        </button>

        <Badge
          className="bg-carnival"
          icon={
            <DonationProviderIcon
              className="size-3"
              provider={donation.provider}
            />
          }
        >
          {donation.provider === "twitchsubscription"
            ? formatTwitchSub(
                donation.providerMetadata as TwitchSubscriptionDonation["providerMetadata"],
              )
            : formatDonationAmount(donation.amount)}
        </Badge>
        {donation.pixels > 0 && (
          <Badge
            className="bg-alveus-green-900"
            icon={<IconPhoto className="size-4" />}
          >
            {donation.pixels.toLocaleString()}
          </Badge>
        )}
        <div
          className={classes(
            "shrink grow overflow-hidden text-nowrap text-ellipsis",
            isNow && "font-bold",
          )}
        >
          {donation.identifier}
        </div>
        <div className="text-right text-sm">{timeFormatted}</div>
      </div>
      {donation.note ? (
        <div className="ml-6 overflow-hidden px-2 py-1 text-base text-ellipsis text-black/80 italic dark:text-white/80">
          {donation.note}
        </div>
      ) : null}
    </motion.div>
  );
}

export default DonationFeedItem;
