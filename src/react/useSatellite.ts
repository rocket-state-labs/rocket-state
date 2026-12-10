import { React } from './reactNamespace';
import { useCommittedRef } from './syncExternalStore';
import { labelFromHook } from '../instrumentation';
import { runFirstTime, Satellite } from '../satellite';
import type { SatelliteEffect, SatelliteOptions } from '../types';

/**
 * Runs a `satellite()` for as long as the component is mounted.
 *
 * The satellite starts after mount and disconnects on unmount (running the
 * effect's pending cleanup). Under `<StrictMode>` React mounts, unmounts, and
 * mounts again; each mount owns its own satellite, so exactly one stays live.
 * Only `useRef` and `useEffect` are used, so this works on React 16.8 and up.
 */
export function useSatellite(effect: SatelliteEffect, options?: SatelliteOptions): void {
  // Every re-run calls the closure of the latest render React committed, so it sees
  // the props that are on screen
  const effectRef = useCommittedRef(effect);
  // Options are read once, when the satellite starts
  const optionsRef = React.useRef(options);

  React.useEffect(() => {
    // Built directly rather than through `satellite()`, so DevTools names this hook
    const label = labelFromHook('useSatellite', optionsRef.current?.identify);
    const instance = new Satellite(() => effectRef.current(), label);
    runFirstTime(instance);
    return () => instance.disconnectSubscriber();
  }, []);
}
