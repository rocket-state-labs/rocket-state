import type { AgentFlowScript } from './flowScript';

/**
 * `/agent/any-store`: `reportStore()` is handed `subscribe` and `getSnapshot` and calls neither
 * until a session reads the store; then it subscribes, reads a snapshot after every call of the
 * listener, and `describeChange` names the cause.
 */
export const anyStoreFlow: AgentFlowScript = {
  title: 'search.ts',
  description: 'A store of the app reported by its subscribe and getSnapshot, which are called only once a session is on',
  height: 168,
  code: [
    "reportStore(store.subscribe, store.getSnapshot, { identify: 'Search' });",
    'rocketStateMcp.enable();',
    "store.setQuery('rope', 'SearchBox');",
  ],
  headings: [
    { x: 12, y: 14, text: 'your store' },
    { x: 238, y: 14, text: 'reportStore()' },
    { x: 460, y: 14, text: 'the server' },
  ],
  tiles: [
    { id: 'store', x: 12, y: 60, width: 180, label: 'store' },
    { id: 'subscribe', x: 238, y: 26, width: 176, label: 'subscribe' },
    { id: 'snapshot', x: 238, y: 100, width: 176, label: 'getSnapshot' },
    { id: 'server', x: 460, y: 60, width: 168, label: 'store/Search' },
  ],
  wires: [
    { id: 'listen', d: 'M192 76 C214 76 216 49 238 49' },
    { id: 'read', d: 'M192 90 C214 90 216 123 238 123' },
    { id: 'send', d: 'M414 123 C436 123 438 90 460 90' },
    { id: 'notify', d: 'M326 72 L326 100' },
  ],
  frames: [
    {
      caption:
        'reportStore() is given the two functions useSyncExternalStore takes. With no session on, it calls neither: a listener can start work in your app.',
      line: 0,
      tiles: {
        store: { value: "{ query: '' }" },
        subscribe: { value: 'not called', state: 'dim' },
        snapshot: { value: 'not called', state: 'dim' },
        server: { value: 'no session', state: 'dim' },
      },
      dim: ['listen', 'read', 'send', 'notify'],
    },
    {
      caption:
        'A session starts and reads the store: it subscribes, takes a snapshot, and the server shows the label at once.',
      line: 1,
      tiles: {
        store: { value: "{ query: '' }", state: 'lit' },
        subscribe: { value: 'listening', state: 'flash' },
        snapshot: { value: "{ query: '' }", state: 'flash' },
        server: { value: "query: ''", state: 'flash' },
      },
      pulses: ['listen', 'read', 'send'],
      dim: ['notify'],
    },
    {
      caption:
        'The store calls the listener. The snapshot is read again and written down, and the server works out what changed: Search.query, from an empty string to rope.',
      line: 2,
      tiles: {
        store: { value: "{ query: 'rope' }", state: 'flash' },
        subscribe: { value: 'called', state: 'flash' },
        snapshot: { value: "{ query: 'rope' }", state: 'flash' },
        server: { value: "query: 'rope'", state: 'flash', note: 'Search.query', notePlace: 'below' },
      },
      pulses: ['listen', 'notify', 'send'],
    },
    {
      caption:
        'describeChange turns what the listener was handed into the action and the origin of the change. Without it, the agent still sees every path that changed.',
      line: 2,
      tiles: {
        store: { value: "{ query: 'rope' }" },
        subscribe: { value: "'SearchBox'", state: 'lit', label: 'the listener was handed' },
        snapshot: { value: "{ query: 'rope' }" },
        server: { value: 'origin SearchBox', state: 'lit', note: 'action setQuery', notePlace: 'below' },
      },
      lit: ['send'],
    },
  ],
};
