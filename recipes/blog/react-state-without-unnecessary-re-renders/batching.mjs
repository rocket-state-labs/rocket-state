// What a batch changes outside React: how often a reaction runs when the nine open todos are finished in one event.
// No component here, so React's own batching cannot hide it. Counts only.
import { pod, satellite, launchPods } from 'rocket-state';
import { createStore } from 'zustand/vanilla';

const makeTodos = () =>
  Array.from({ length: 20 }, (_unused, index) => ({
    id: index + 1,
    title: `Todo ${index + 1}`,
    done: (index + 1) % 2 === 0 || index + 1 === 3,
  }));
// The todo tree's state after todo 3 was toggled to done: nine are open.
const openIds = [1, 5, 7, 9, 11, 13, 15, 17, 19];
const openCountOf = (todos) => todos.filter((todo) => !todo.done).length;

// Rocket State: a satellite that reads the open count, and a pod listener on the whole list.
async function pods(label, write) {
  const app$ = pod({ todos: makeTodos() });
  let satelliteRuns = 0;
  const seen = [];
  satellite(() => {
    satelliteRuns += 1;
    seen.push(openCountOf(app$.todos.get()));
  });
  let listenerCalls = 0;
  app$.todos.onChange(() => (listenerCalls += 1));
  satelliteRuns = 0; // the first run is the setup
  seen.length = 0;
  write(app$);
  console.log(
    `rocket-state, ${label}: satellite ran ${satelliteRuns} time(s) and saw open counts ${JSON.stringify(seen)}; onChange listener called ${listenerCalls} time(s)`,
  );
}
await pods('nine writes, no launchPods', (app$) =>
  openIds.forEach((id) => app$.todos[id - 1].done.set(true)),
);
await pods('the same nine writes inside launchPods()', (app$) =>
  launchPods(() => openIds.forEach((id) => app$.todos[id - 1].done.set(true))),
);

// Zustand: a subscribe listener, as a useSyncExternalStore subscription would be.
function zustand(label, write) {
  const store = createStore((set) => ({
    todos: makeTodos(),
    finish: (ids) =>
      set((state) => ({
        todos: state.todos.map((todo) => (ids.includes(todo.id) ? { ...todo, done: true } : todo)),
      })),
  }));
  let listenerCalls = 0;
  const seen = [];
  store.subscribe((state) => {
    listenerCalls += 1;
    seen.push(openCountOf(state.todos));
  });
  write(store);
  console.log(
    `zustand, ${label}: subscribe listener called ${listenerCalls} time(s) and saw open counts ${JSON.stringify(seen)}`,
  );
}
zustand('nine set() calls, one per todo', (store) =>
  openIds.forEach((id) => store.getState().finish([id])),
);
zustand('one set() call for all nine', (store) => store.getState().finish(openIds));
