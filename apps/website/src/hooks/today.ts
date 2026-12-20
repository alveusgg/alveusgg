import type { DateTime } from "luxon";
import { useEffect, useState } from "react";

import { getToday } from "@/utils/datetime";

export default function useToday(timeZone?: string) {
  const [today, setToday] = useState<DateTime>();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect, @eslint-react/set-state-in-effect -- Today depends on the current time, so it is set after hydration.
    setToday(getToday(timeZone));
  }, [timeZone]);

  return today;
}
