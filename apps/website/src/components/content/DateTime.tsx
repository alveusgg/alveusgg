import { useSyncExternalStore } from "react";

import {
  type DateTimeFormat,
  formatDateTime,
  formatDateTimeLocal,
} from "@/utils/datetime";
import { DATETIME_ALVEUS_ZONE } from "@/utils/timezone";

type DateTimeProps = {
  date: Date;
  format?: Partial<DateTimeFormat>;
};

const emptySubscribe = () => () => {};

const DateTime = ({ date, format }: DateTimeProps) => {
  // The visitor's time zone is only known on the client, so the server (and hydration)
  // renders in Alveus' time zone, then the client switches to the visitor's
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true, // Client snapshot
    () => false, // Server snapshot
  );

  return (
    <time dateTime={date.toISOString()}>
      {isClient
        ? formatDateTimeLocal(date, format)
        : formatDateTime(
            date,
            { ...format, timezone: format?.timezone ?? true },
            { zone: DATETIME_ALVEUS_ZONE },
          )}
    </time>
  );
};

export default DateTime;
