'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { Pod } from 'rocket-state';
import { usePod } from 'rocket-state/react';

export interface Profile {
  name: string;
  plan: 'free' | 'pro';
}

const ProfileContext = createContext<Pod<Profile> | null>(null);

/**
 * State that belongs to ONE request (the signed-in user): a pod made inside a
 * component, shared through context. Every server render gets its own, and the
 * HTML already holds the data, so there is nothing to hydrate and no mismatch.
 */
export function ProfileProvider({
  initialProfile,
  children,
}: {
  initialProfile: Profile;
  children: ReactNode;
}) {
  const profile$ = usePod(initialProfile, { identify: 'Profile' });
  return <ProfileContext.Provider value={profile$}>{children}</ProfileContext.Provider>;
}

export function useProfilePod(): Pod<Profile> {
  const profile$ = useContext(ProfileContext);
  if (profile$ === null) {
    throw new Error('useProfilePod() must be used inside <ProfileProvider>');
  }
  return profile$;
}
