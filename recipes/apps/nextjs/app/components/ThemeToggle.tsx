'use client';

import { useEffect, useState } from 'react';
import { origin } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';
import { settings$ } from '../state/settings';

/** A persisted value, shown only after mount: the server and the first client render agree on "nothing". */
export function ThemeToggle() {
  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => setHasMounted(true), []);
  const theme = usePodValue(settings$.theme);
  if (!hasMounted) {
    return null;
  }
  return (
    <button
      onClick={() =>
        settings$.theme.set(theme === 'dark' ? 'light' : 'dark', origin('Theme toggle'))
      }
    >
      Theme: {theme}
    </button>
  );
}
