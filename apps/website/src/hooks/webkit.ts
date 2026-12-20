import { useEffect, useState } from "react";

import { getIsIos, getIsSafari } from "@/utils/browser-detection";

const useIsWebKit = () => {
  const [isWebKit, setIsWebKit] = useState<boolean | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect, @eslint-react/set-state-in-effect -- The browser can only be detected after hydration.
    setIsWebKit(getIsIos() || getIsSafari());
  }, []);

  return isWebKit;
};

export default useIsWebKit;
