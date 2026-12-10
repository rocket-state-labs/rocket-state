import { origin, pod } from 'rocket-state';

export interface Mission {
  id: number;
  name: string;
  crew: number;
  status: 'planned' | 'launched';
}

// State of the SERVER PROCESS: one copy for every request it handles. That is right
// for what the server itself owns (a catalog, a cache, counters) and wrong for
// anything that belongs to one user: that goes through props, see ProfileProvider.
const missions$ = pod<Mission[]>(
  [
    { id: 1, name: 'Aurora', crew: 3, status: 'launched' },
    { id: 2, name: 'Borealis', crew: 5, status: 'planned' },
  ],
  { identify: 'Missions (server)' },
);
const requests$ = pod({ served: 0 }, { identify: 'Requests (server)' });

export function listMissions(route: string): Mission[] {
  requests$.served.set((served) => served + 1, origin(route));
  return missions$.peek();
}

export function launchMission(id: number, route: string): Mission | undefined {
  const index = missions$.peek().findIndex((mission) => mission.id === id);
  if (index < 0) {
    return undefined;
  }
  missions$[index].status.set('launched', origin(route));
  return missions$[index].peek();
}
