import { type DateTimeFormat, formatDateTime } from "@/utils/datetime";

import { useLocalTimezone } from "@/hooks/timezone";

type DateTimeProps = {
  date: Date;
  format?: Partial<DateTimeFormat>;
};

const DateTime = ({ date, format }: DateTimeProps) => {
  const timezoneOptions = useLocalTimezone();
  const formattedDate = formatDateTime(
    date,
    { ...format, timezone: format?.timezone ?? true },
    timezoneOptions,
  );

  return <time dateTime={date.toISOString()}>{formattedDate}</time>;
};

export default DateTime;
