import { useEffect, useState, useSyncExternalStore } from "react";

import {
  type DateTimeFormat,
  type DateTimeOptions,
  formatDateTime,
} from "@/utils/datetime";
import { DATETIME_ALVEUS_ZONE, getShortTimezoneName } from "@/utils/timezone";

export const DATETIME_USER_ZONE =
  Intl.DateTimeFormat().resolvedOptions().timeZone;

export const DATETIME_USER_ZONE_SHORT = getShortTimezoneName({
  locale: undefined,
});

export default function useTimezone() {
  const [timezone, setTimezone] = useState(() => {
    const storageTz =
      typeof localStorage !== "undefined"
        ? localStorage.getItem("timezone")
        : null;
    return storageTz || DATETIME_USER_ZONE;
  });

  useEffect(() => {
    localStorage.setItem("timezone", timezone);
  }, [timezone]);

  return [timezone || DATETIME_USER_ZONE, setTimezone] as const;
}

const emptySubscribe = () => () => {};

const ALVEUS_TIMEZONE_OPTIONS: DateTimeOptions = {
  zone: DATETIME_ALVEUS_ZONE,
  locale: "en-US",
};
const BROWSER_TIMEZONE_OPTIONS: DateTimeOptions = {
  zone: null,
  locale: null,
}; // null uses the browser's

// Formats the date in the browser's time zone and locale, but in Alveus' on the server
// (and during hydration) so the server and client render the same text
export function useHydrationSafeLocalTime(
  date: Date,
  format?: Partial<DateTimeFormat>,
) {
  const timezoneOptions = useSyncExternalStore(
    emptySubscribe,
    () => BROWSER_TIMEZONE_OPTIONS, // Client snapshot
    () => ALVEUS_TIMEZONE_OPTIONS, // Server snapshot
  );

  return formatDateTime(
    date,
    { ...format, timezone: format?.timezone ?? true },
    timezoneOptions,
  );
}
