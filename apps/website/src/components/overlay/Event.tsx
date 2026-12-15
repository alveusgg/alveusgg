import { keepPreviousData } from "@tanstack/react-query";
import { type HTMLProps, useEffect, useState } from "react";

import { getFormattedTitle } from "@/data/calendar-events";
import { channels } from "@/data/twitch";

import { classes } from "@/utils/classes";
import { formatDateTimeRelative } from "@/utils/datetime";
import { DATETIME_ALVEUS_ZONE } from "@/utils/timezone";
import { trpc } from "@/utils/trpc";

const Event = ({ className, ...props }: HTMLProps<HTMLDivElement>) => {
  // Set the range for upcoming events to the next 3 days
  // Refresh every 60s
  const [upcomingRange, setUpcomingRange] = useState<[Date, Date]>();
  useEffect(() => {
    const updateRange = () => {
      const now = new Date();
      const next = new Date(now);
      next.setDate(next.getDate() + 3);
      setUpcomingRange([now, next]);
    };

    updateRange();
    const interval = setInterval(updateRange, 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // Get the upcoming events and the first event ID
  // Refresh when the range changes
  const { data: events } = trpc.calendarEvents.getCalendarEvents.useQuery(
    { start: upcomingRange?.[0], end: upcomingRange?.[1], hasTime: true },
    { enabled: upcomingRange !== undefined, placeholderData: keepPreviousData },
  );

  // Keep the last events we got, so a failed refresh doesn't hide the event
  const [lastEvents, setLastEvents] = useState(events);
  if (events && events !== lastEvents) setLastEvents(events);

  const event = lastEvents?.find(channels.alveus.calendarEventFilter);

  if (!event) return null;

  return (
    <div
      className={classes(className, "font-bold text-white text-stroke")}
      {...props}
    >
      <p>Upcoming:</p>
      <p className="text-xl">
        {getFormattedTitle(event, channels.alveus.username, 30)}
      </p>
      <p className="text-xl">
        {formatDateTimeRelative(
          event.startAt,
          {
            style: "long",
            time: event.hasTime ? "minutes" : undefined,
            timezone: event.hasTime,
          },
          { zone: DATETIME_ALVEUS_ZONE },
        )}
      </p>
    </div>
  );
};

export default Event;
