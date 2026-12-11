/**
 * Legend-State's replay on its first page: a todo shows on screen and never reaches the
 * server, and the agent finds the save that failed in the observable's sync state. Every
 * result row is what `npx rocket-state mcp` returned in one recorded run of Legend-State
 * 3.0.0-beta.48 with `reportLegendObservable(todos$, { identify: 'Todos', syncState:
 * syncState(todos$) })`: the ids are that run's, and the second session's events are
 * numbered on from the first, as the server numbers them after a reload. The observable:
 *
 *     const todos$ = observable(synced({
 *       initial: { items: [] },
 *       get: () => api.load({ Authorization: `Bearer ${token}` }),
 *       set: ({ value }) => api.save(value.items, {}),   // the token is missing here
 *     }));
 *
 * (The hero's own scene, `<AgentScene library="legend-state" />`, plays another story on the
 * same page: a badge read with `peek()`. This one is a bug of local-first sync.)
 */
import { defineAgentReplay } from '../../hub/replay/defineAgentReplay';

export const LegendStateAgentReplay = defineAgentReplay({
  library: 'legend-state',
  source: 'legend',
  label: 'Todos sync',
  appName: 'Orbit Tasks',
  taskName: 'Lost todo',
  assistant: 'claude',
  assistantName: 'Claude',
  card: {
    screen: { name: 'Todos on screen', value: '1' },
    store: { path: 'Todos sync.error', value: 'none' },
  },
  steps: [
    { kind: 'prompt', text: 'A todo I add shows up, but never reaches my phone. Why?' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'status',
      detail: '',
      say: [
        'Two labels from ',
        { code: 'legend' },
        ': the todos, ',
        { code: 'Todos' },
        ', and their sync state, ',
        { code: 'Todos sync' },
        '. I keep the cursor and add one.',
      ],
    },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Add" after "Pack the antenna"' },
    { kind: 'report', value: 'none', action: 'pendingChanges["items/1"]', screen: '2' },
    { kind: 'report', value: 'Error: 401 Unauthorized', action: 'error', screen: '2' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, settleMs: 300, detail: "changes"',
      rows: [
        {
          id: 16820175603006,
          type: 'legend/Todos',
          fields: [{ key: 'changes', value: 'Todos.items[1] → "Pack the antenna"' }],
        },
        {
          id: 16820175603007,
          type: 'legend/Todos sync',
          fields: [
            {
              key: 'changes',
              value:
                'Todos sync.numPendingSets 0 → 1, Todos sync.pendingChanges["items/1"] → { previous: null, value: "Pack the antenna" }',
            },
          ],
        },
        {
          id: 16820175603008,
          type: 'legend/Todos sync',
          fields: [{ key: 'changes', value: 'Todos sync.isSetting false → true' }],
        },
        {
          id: 16820175603009,
          type: 'legend/Todos sync',
          fields: [{ key: 'changes', value: 'Todos sync.error → Error: 401 Unauthorized' }],
        },
      ],
      say: [
        'The todo reached the observable and was queued for the server in ',
        { code: 'pendingChanges' },
        '. The save went out, ',
        { code: 'isSetting' },
        ', and failed: ',
        { code: 'error' },
        ' is a 401. The screen shows a todo the server refused.',
      ],
    },
    {
      kind: 'tool',
      server: 'editor',
      call: 'edit',
      detail: 'src/state/todos.ts',
      say: [
        'The ',
        { code: 'get' },
        ' of ',
        { code: 'synced()' },
        ' sends the token and its ',
        { code: 'set' },
        ' did not. It sends the same ',
        { code: 'Authorization' },
        ' header now.',
      ],
    },
    { kind: 'reload' },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Add" after "Pack the antenna"' },
    { kind: 'report', value: 'none', action: 'pendingChanges["items/1"]', screen: '2' },
    { kind: 'report', value: 'none', action: 'pendingChanges: {}', screen: '2' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, settleMs: 300, detail: "changes"',
      rows: [
        {
          id: 16820175603015,
          type: 'legend/Todos',
          fields: [{ key: 'changes', value: 'Todos.items[1] → "Pack the antenna"' }],
        },
        {
          id: 16820175603016,
          type: 'legend/Todos sync',
          fields: [
            {
              key: 'changes',
              value:
                'Todos sync.numPendingSets 0 → 1, Todos sync.pendingChanges["items/1"] → { previous: null, value: "Pack the antenna" }',
            },
          ],
        },
        {
          id: 16820175603017,
          type: 'legend/Todos sync',
          fields: [{ key: 'changes', value: 'Todos sync.isSetting false → true' }],
        },
        {
          id: 16820175603018,
          type: 'legend/Todos sync',
          fields: [
            {
              key: 'changes',
              value: 'Todos sync.numPendingSets 1 → 0, Todos sync.pendingChanges["items/1"] removed',
            },
          ],
        },
        {
          id: 16820175603019,
          type: 'legend/Todos sync',
          fields: [{ key: 'changes', value: 'Todos sync.isSetting true → false' }],
        },
      ],
      say: [
        'Fixed: the save came back with no error, and ',
        { code: 'pendingChanges' },
        ' is empty again. The server has the todo.',
      ],
    },
  ],
  caption: {
    title: 'A local-first bug the screen cannot show',
    text: 'A save the server refused, found in the sync state',
  },
  description:
    'A replay of a coding agent at work on a Legend-State app whose new todos never reach the ' +
    "user's other devices. It calls status, which lists the labels Todos and Todos sync, adds a " +
    'todo in the browser, and calls wait_for_event: Todos.items[1] is the new todo, Todos sync ' +
    'lists it in pendingChanges, isSetting goes from false to true, and Todos sync.error becomes ' +
    'Error: 401 Unauthorized. The agent says the save went out and the server refused it; it ' +
    'edits the set function of synced() to send the Authorization header that get already sends, ' +
    'adds the todo again, and the events show the save ending with no error and pendingChanges ' +
    'empty again.',
});
