import { keepPreviousData } from "@tanstack/react-query";
import { type HTMLProps, useEffect, useMemo, useState } from "react";

import type { CalendarEvent } from "@alveusgg/database";

import { getFormattedTitle } from "@/data/calendar-events";
import { channels } from "@/data/twitch";

import { classes } from "@/utils/classes";
import { formatDateTimeRelative } from "@/utils/datetime";
import { DATETIME_ALVEUS_ZONE } from "@/utils/timezone";
import { trpc } from "@/utils/trpc";

// Keep the current event unless the upcoming one has changed,
// as the objects from the query are new on every refresh
const getStableEvent = (
  event: CalendarEvent | undefined,
  events: CalendarEvent[] | undefined,
) => {
  if (!events) return event;

  const upcoming = events.find(channels.alveus.calendarEventFilter);
  if (!upcoming) {
    return undefined;
  }

  const hasChanged =
    !event ||
    Object.entries(upcoming).some(([key, value]) => {
      if (!(key in event)) return true;
      const val = event[key as keyof CalendarEvent];

      // Handle dates as they are objects
      if (value instanceof Date && val instanceof Date) {
        return value.getTime() !== val.getTime();
      }
      return value !== val;
    });
  if (hasChanged) {
    return upcoming;
  }

  return event;
};

const getUpcomingRange = (): [Date, Date] => {
  const now = new Date();
  const next = new Date(now);
  next.setDate(next.getDate() + 3);
  return [now, next];
};

const Event = ({ className, ...props }: HTMLProps<HTMLDivElement>) => {
  // Set the range for upcoming events to the next 3 days
  // Refresh every 60s
  const [upcomingRange, setUpcomingRange] = useState(getUpcomingRange);
  useEffect(() => {
    const updateRange = () => {
      setUpcomingRange(getUpcomingRange());
    };

    const interval = setInterval(updateRange, 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // Get the upcoming events and the first event ID
  // Refresh when the range changes
  const { data: events } = trpc.calendarEvents.getCalendarEvents.useQuery(
    { start: upcomingRange?.[0], end: upcomingRange?.[1], hasTime: true },
    { enabled: upcomingRange !== undefined, placeholderData: keepPreviousData },
  );

  // Ensure we hold a stable reference to the event
  const [event, setEvent] = useState<CalendarEvent>();
  const stableEvent = useMemo(
    () => getStableEvent(event, events),
    [event, events],
  );
  if (stableEvent !== event) setEvent(stableEvent);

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
