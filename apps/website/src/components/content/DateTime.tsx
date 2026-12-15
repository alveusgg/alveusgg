import { type DateTimeFormat, formatDateTimeLocal } from "@/utils/datetime";

type DateTimeProps = {
  date: Date;
  format?: Partial<DateTimeFormat>;
};

const DateTime = ({ date, format }: DateTimeProps) => (
  <time dateTime={date.toISOString()}>{formatDateTimeLocal(date, format)}</time>
);

export default DateTime;
