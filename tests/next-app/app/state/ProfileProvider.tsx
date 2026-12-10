'use client';

import React, { createContext, useContext, type ReactNode } from 'react';
import type { Pod } from 'rocket-state';
import { Satellite, usePod } from 'rocket-state/react';

export interface Profile {
  name: string;
  plan: 'free' | 'pro';
}

const ProfileContext = createContext<Pod<Profile> | null>(null);

export function ProfileProvider({
  initialProfile,
  children,
}: {
  initialProfile: Profile;
  children: ReactNode;
}) {
  const profile$ = usePod(initialProfile); // first render only; later props are ignored
  return <ProfileContext.Provider value={profile$}>{children}</ProfileContext.Provider>;
}

export function useProfilePod(): Pod<Profile> {
  const profile$ = useContext(ProfileContext);
  if (profile$ === null) {
    throw new Error('useProfilePod() must be used inside <ProfileProvider>');
  }
  return profile$;
}

export function ProfileName() {
  const profile$ = useProfilePod();
  return (
    <p>
      <span id="profile-name">
        <Satellite>{profile$.name}</Satellite>
      </span>
      <button id="upgrade" type="button" onClick={() => profile$.plan.set('pro')}>
        Upgrade
      </button>
      <span id="profile-plan">
        <Satellite>{profile$.plan}</Satellite>
      </span>
    </p>
  );
}
