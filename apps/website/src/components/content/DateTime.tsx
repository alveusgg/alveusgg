import { type DateTimeFormat } from "@/utils/datetime";

import { useHydrationSafeLocalTime } from "@/hooks/timezone";

type DateTimeProps = {
  date: Date;
  format?: Partial<DateTimeFormat>;
};

const DateTime = ({ date, format }: DateTimeProps) => {
  const formattedDate = useHydrationSafeLocalTime(date, format);

  return <time dateTime={date.toISOString()}>{formattedDate}</time>;
};

export default DateTime;
