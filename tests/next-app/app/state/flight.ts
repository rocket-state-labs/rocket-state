import { pod } from 'rocket-state';
import { asyncPod } from 'rocket-state/async';
import { reducerPod } from 'rocket-state/reducer';

export interface Check {
  id: number;
  title: string;
}

// Module-level pods: one per browser tab, and one per server process. Nothing
// request-specific is ever written to them on the server.
export const flight$ = pod(
  {
    commander: 'Ada',
    fuel: 100,
    checks: [
      { id: 1, title: 'Fuel' },
      { id: 2, title: 'Engines' },
    ] as Check[],
  },
  { identify: 'Flight' },
);

export const checkCount$ = pod(() => flight$.checks.get().length);

export const launches$ = reducerPod((count: number, action: { type: 'launched' }) => {
  return action.type === 'launched' ? count + 1 : count;
}, 0);

// With `initialArgs`, the fetch starts when this module is first evaluated, on a server too
export const guidance$ = asyncPod(async (system: string) => `${system} go`, {
  initialArgs: ['Guidance'],
});

export interface Catalog {
  rockets: string[];
}

// Filled on the client with `.hydrate()`; on the server it keeps this initial value
export const catalog$ = pod<Catalog>({ rockets: [] });
