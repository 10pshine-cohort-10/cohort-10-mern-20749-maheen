import { useEffect, useState } from 'react';

// gives back the value only after it stops changing for `delay` ms.
// used for search, so we don't send a request on every key press
export function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
