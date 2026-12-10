'use client';

import { useEffect, type ReactNode } from 'react';
import { origin } from 'rocket-state';
import type { Mission } from '../../server/missions';
import { missions$ } from './missions';

// #region snippet
/**
 * Moves data a Server Component loaded into a global pod, in the browser only.
 *
 * In an effect, so that the server's copy of the pod is never written (that copy
 * is shared by every request). `.hydrate()` is one change, and does nothing when
 * given the value the pod already holds.
 */
export function MissionsHydrator({
  missions,
  children,
}: {
  missions: Mission[];
  children: ReactNode;
}) {
  useEffect(() => {
    missions$.hydrate(missions, origin('MissionsHydrator'));
  }, [missions]);
  return <>{children}</>;
}
// #endregion snippet
