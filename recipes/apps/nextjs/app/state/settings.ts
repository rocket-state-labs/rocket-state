import { persist, pod } from 'rocket-state';

// Kept in localStorage. The server has none, so it renders the initial value while
// the browser's first render may already hold the stored one: render it after mount
// (see ThemeToggle), or React reports a hydration mismatch.
export const settings$ = pod(
  { theme: 'dark' as 'dark' | 'light' },
  { persist: persist('settings'), identify: 'Settings' },
);
