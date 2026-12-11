import type { AgentFlowScript } from './flowScript';

/**
 * `/agent/errors`: a component throws and a boundary catches it; `reportRootErrors()` reports
 * it as `error/react caught`; `status` counts it; then a promise rejects with no handler, and
 * `wait_for_event` with `error: true` returns `error/unhandled rejection`.
 */
export const errorsFlow: AgentFlowScript = {
  title: 'main.tsx',
  description: 'Errors a React root caught and a promise nobody handled, reported as events the agent reads',
  height: 206,
  code: [
    'reportErrors();',
    'createRoot(container, { ...reportRootErrors() }).render(<App />);',
    'status()',
    'wait_for_event({ cursor, error: true })',
  ],
  headings: [
    { x: 12, y: 14, text: 'your app' },
    { x: 246, y: 14, text: 'the server' },
    { x: 460, y: 14, text: 'the agent' },
  ],
  tiles: [
    { id: 'profile', x: 12, y: 26, width: 190, label: '<Profile>' },
    { id: 'root', x: 12, y: 92, width: 190, label: 'React root' },
    { id: 'fetch', x: 12, y: 158, width: 190, label: 'loadCart()' },
    { id: 'server', x: 246, y: 92, width: 170, label: 'npx rocket-state mcp' },
    { id: 'agent', x: 460, y: 92, width: 168, label: 'calls' },
  ],
  wires: [
    { id: 'caught', d: 'M107 72 L107 92' },
    { id: 'rootReport', d: 'M202 115 L246 115' },
    { id: 'rejection', d: 'M202 181 C226 181 224 124 246 124' },
    { id: 'call', d: 'M460 124 L416 124' },
    { id: 'answer', d: 'M416 106 L460 106' },
  ],
  frames: [
    {
      caption:
        'Two lines, in development: reportErrors() for what nothing catches, reportRootErrors() for what a React root catches or recovers from.',
      line: 1,
      tiles: {
        profile: { value: 'user.name' },
        root: { value: 'reportRootErrors()', state: 'lit' },
        fetch: { value: "fetch('/api/cart')" },
        server: { value: 'errorEvents 0' },
        agent: { value: 'driving the app' },
      },
      dim: ['caught', 'rootReport', 'rejection', 'call', 'answer'],
    },
    {
      caption:
        'A component throws and a boundary catches it. The root reports an event of its own, error/react caught, with the name and message and the components it was thrown in.',
      line: 1,
      tiles: {
        profile: { value: 'TypeError', state: 'flash' },
        root: { value: 'react caught', state: 'flash' },
        fetch: { value: "fetch('/api/cart')" },
        server: { value: 'errorEvents 1', state: 'flash' },
        agent: { value: 'driving the app' },
      },
      pulses: ['caught', 'rootReport'],
      dim: ['rejection', 'call', 'answer'],
    },
    {
      caption:
        'status counts the errors held and names the newest. The agent learns that something threw without a console it could read.',
      line: 2,
      tiles: {
        profile: { value: 'TypeError' },
        root: { value: 'react caught' },
        fetch: { value: "fetch('/api/cart')" },
        server: { value: 'errorEvents 1', state: 'lit' },
        agent: { value: 'status', state: 'flash', note: 'latestError', notePlace: 'below' },
      },
      pulses: ['call', 'answer'],
      dim: ['caught', 'rootReport', 'rejection'],
    },
    {
      caption:
        'wait_for_event with error: true waits for the next one: a promise that rejected with no handler, which reportErrors() reports as error/unhandled rejection.',
      line: 3,
      tiles: {
        profile: { value: 'TypeError', state: 'dim' },
        root: { value: 'react caught', state: 'dim' },
        fetch: { value: 'rejected', state: 'flash' },
        server: { value: 'errorEvents 2', state: 'flash' },
        agent: { value: 'wait_for_event', state: 'lit', note: 'error: true', notePlace: 'below' },
      },
      pulses: ['rejection', 'answer'],
      lit: ['call'],
      dim: ['caught', 'rootReport'],
    },
  ],
};
