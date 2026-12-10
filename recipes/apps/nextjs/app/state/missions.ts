import { origin, pod } from 'rocket-state';
import { asyncPod } from 'rocket-state/async';
import type { Mission } from '../../server/missions';

// Client state. `rocket-state` and `rocket-state/async` never touch a browser global
// when imported, so this file is safe to import anywhere; it is written only in the
// browser (see MissionsHydrator), so the server's copy stays at its initial value.
export const missions$ = pod<Mission[]>([], { identify: 'Missions' });

export const launched$ = pod(() =>
  missions$.get().filter((mission) => mission.status === 'launched'),
);

/** Launches a mission on the server, then puts its answer into the list. */
export const launch$ = asyncPod(
  async (id: number) => {
    const response = await fetch('/api/missions', { method: 'POST', body: JSON.stringify({ id }) });
    const mission = (await response.json()) as Mission;
    const index = missions$.peek().findIndex((existing) => existing.id === mission.id);
    missions$[index].set(mission, origin('launch$: server answer'));
    return mission;
  },
  { identify: 'Launch request' },
);
