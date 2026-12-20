import { useEffect, useState } from "react";

const useLocaleString = (value: number) => {
  const [formattedValue, setFormattedValue] = useState(
    value.toLocaleString("en-US"),
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect, @eslint-react/set-state-in-effect -- The visitor's locale is only known in the browser, after hydration.
    setFormattedValue(value.toLocaleString());
  }, [value]);

  return formattedValue;
};

export default useLocaleString;
