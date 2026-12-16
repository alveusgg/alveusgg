import { useState } from "react";

// State that resets to `resetTo` whenever `watch` changes, without an extra render
// https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
export default function useResettableState<T>(
  resetTo: T,
  watch: unknown = resetTo,
) {
  const [state, setState] = useState(resetTo);
  const [previousWatch, setPreviousWatch] = useState(watch);
  if (!Object.is(watch, previousWatch)) {
    setPreviousWatch(watch);
    setState(resetTo);
  }
  return [state, setState] as const;
}
