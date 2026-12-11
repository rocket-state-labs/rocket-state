import type { AgentFlowScript } from './flowScript';

/**
 * `/agent/session`: stores connected before the session wait; the switch starts it and every
 * store says what it holds; a change reports; an app with pods turns the session on with the
 * bridge instead, and its stores report beside the pods.
 */
export const sessionFlow: AgentFlowScript = {
  title: 'main.ts',
  description: 'Two stores reporting into one session, which an app with pods starts with the bridge',
  height: 222,
  code: [
    "reportZustandStore(useUi, { identify: 'Ui' });",
    "rocketStateMcp.enable({ name: 'Orbit Supply' });",
    'useUi.setState({ cartOpen: true });',
    'rocketStateReduxDevTools.enable({ mcp: {} }); // an app with pods, instead',
  ],
  headings: [
    { x: 12, y: 14, text: 'your app' },
    { x: 252, y: 14, text: 'one session' },
    { x: 460, y: 14, text: 'the server' },
  ],
  tiles: [
    { id: 'ui', x: 12, y: 26, width: 196, label: 'zustand/Ui' },
    { id: 'shop', x: 12, y: 96, width: 196, label: 'redux/Shop' },
    { id: 'pod', x: 12, y: 166, width: 196, label: 'pod/User' },
    { id: 'session', x: 252, y: 96, width: 164, label: 'turned on by' },
    { id: 'server', x: 460, y: 96, width: 168, label: 'npx rocket-state mcp' },
  ],
  wires: [
    { id: 'ui', d: 'M208 49 C232 49 230 112 252 112' },
    { id: 'shop', d: 'M208 119 L252 119' },
    { id: 'pod', d: 'M208 189 C232 189 230 126 252 126' },
    { id: 'send', d: 'M416 119 L460 119' },
  ],
  frames: [
    {
      caption:
        'Stores are connected under labels, in any order. While no session is on they send nothing, and nothing of them is read.',
      line: 0,
      tiles: {
        ui: { value: '{ cartOpen: false }', note: 'waits', notePlace: 'below' },
        shop: { value: '{ cart: {…} }' },
        session: { value: 'nothing yet', state: 'dim' },
        server: { value: 'no app', state: 'dim' },
      },
      hidden: ['pod'],
      cut: ['pod'],
      dim: ['ui', 'shop', 'send'],
    },
    {
      caption:
        'rocketStateMcp.enable() starts the session, and every store connected so far tells it what it holds. The server shows them before anything changes.',
      line: 1,
      tiles: {
        ui: { value: '{ cartOpen: false }', state: 'lit' },
        shop: { value: '{ cart: {…} }', state: 'lit' },
        session: { value: 'rocketStateMcp', state: 'flash' },
        server: { value: 'Ui · Shop', state: 'flash', note: 'two labels', notePlace: 'below' },
      },
      hidden: ['pod'],
      cut: ['pod'],
      pulses: ['ui', 'shop', 'send'],
    },
    {
      caption:
        'A store that changes reports. The server works out what changed, path by path: Ui.cartOpen, from false to true.',
      line: 2,
      tiles: {
        ui: { value: '{ cartOpen: true }', state: 'flash' },
        shop: { value: '{ cart: {…} }' },
        session: { value: 'rocketStateMcp', state: 'lit' },
        server: { value: 'zustand/Ui', state: 'flash', note: 'Ui.cartOpen', notePlace: 'below' },
      },
      hidden: ['pod'],
      cut: ['pod'],
      pulses: ['ui', 'send'],
    },
    {
      caption:
        'An app with pods turns the session on with the bridge it uses for Redux DevTools. Its stores report into that session, beside the pods: one session per program.',
      line: 3,
      tiles: {
        ui: { value: '{ cartOpen: true }', state: 'lit' },
        shop: { value: '{ cart: {…} }', state: 'lit' },
        pod: { value: "{ name: 'Ada' }", state: 'flash' },
        session: { value: 'enable({ mcp })', state: 'flash' },
        server: { value: 'Ui · Shop · User', state: 'lit' },
      },
      pulses: ['pod', 'ui', 'shop', 'send'],
    },
  ],
};
