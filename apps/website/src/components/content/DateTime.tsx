import { useEffect, useState } from "react";

import { type DateTimeFormat, formatDateTimeLocal } from "@/utils/datetime";

type DateTimeProps = {
  date: Date;
  format?: Partial<DateTimeFormat>;
};

const DateTime = ({ date, format }: DateTimeProps) => {
  // On client load, and when the settings change, reformat the date
  const [formattedDate, setFormattedDate] = useState<string>(() =>
    formatDateTimeLocal(date, format),
  );
  useEffect(() => {
    setFormattedDate(formatDateTimeLocal(date, format));
  }, [date, format]);

  return <time dateTime={date.toISOString()}>{formattedDate}</time>;
};

export default DateTime;
