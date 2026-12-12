// synced-legend3.ts: a Legend-State 3 todo list synced with a server that refuses the next save,
// reported by the adapter with its sync state.
// Legend-State 3 is installed beside version 2 under the name @legendapp/state-v3; in an app of
// your own it is @legendapp/state at version 3.
import { observable, syncState } from '@legendapp/state-v3';
import { synced } from '@legendapp/state-v3/sync';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

const wait = (milliseconds: number) => new Promise((done) => setTimeout(done, milliseconds));
const server = { refuseNextSave: false };

export const todos$ = observable(
  synced({
    initial: { items: [] as string[] },
    get: async () => {
      await wait(40);
      return { items: ['Check the fuel'] };
    },
    set: async () => {
      await wait(40);
      if (server.refuseNextSave) throw new Error('401 Unauthorized');
    },
  }),
);

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Tasks',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
  reportLegendObservable(todos$, { identify: 'Todos', syncState: syncState(todos$) });
}

/** The server will refuse the next save; the user adds a todo. */
export function addTodoTheServerRefuses(todo: string): void {
  server.refuseNextSave = true;
  todos$.items.push(todo);
}
