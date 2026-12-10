import { persist, pod } from 'rocket-state';

export interface Settings {
  theme: 'light' | 'dark';
  units: 'metric' | 'imperial';
  notifications: { email: boolean; push: boolean };
}

// Kept in localStorage under "settings". A setting added in a later release keeps
// its default for someone whose stored value does not have it yet.
export const settings$ = pod<Settings>(
  { theme: 'dark', units: 'metric', notifications: { email: true, push: false } },
  { persist: persist('settings'), identify: 'Settings' },
);
