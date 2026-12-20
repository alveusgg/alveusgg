import { type ReactNode, useEffect, useState } from "react";

function useIsTimeLocked(lockedUntil: Date | undefined) {
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (!lockedUntil) {
      // eslint-disable-next-line react-hooks/set-state-in-effect, @eslint-react/set-state-in-effect -- The lock depends on the current time, which differs between the server and the browser.
      setLocked(false);
      return;
    }

    const lock = lockedUntil.getTime();
    const timeToUnlock = lock - Date.now();
    if (timeToUnlock <= 0) {
      // eslint-disable-next-line @eslint-react/set-state-in-effect -- See above comment
      setLocked(false);
      return;
    }

    // eslint-disable-next-line @eslint-react/set-state-in-effect -- See above comment
    setLocked(true);
    const id = setTimeout(() => {
      setLocked(false);
    }, timeToUnlock);
    return () => clearTimeout(id);
  }, [lockedUntil]);

  return locked;
}

export function RenderTimeLocked(props: {
  children: (locked: boolean) => ReactNode;
  lockedUntil: Date | undefined;
}) {
  const isLocked = useIsTimeLocked(props.lockedUntil);
  return props.children(isLocked);
}
