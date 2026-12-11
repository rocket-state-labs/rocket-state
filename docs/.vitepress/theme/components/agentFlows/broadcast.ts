import type { AgentFlowScript } from './flowScript';

/**
 * `/agent/broadcast`: a click that changes no state (a hand-over to a payment page) reads as
 * nothing at all, until the app says so with `broadcast()`. The event is `broadcast/<name>`,
 * its payload the `action`, and the agent waits for it with `source: "broadcast"`.
 */
export const broadcastFlow: AgentFlowScript = {
  title: 'checkout.ts',
  description: 'A click that changes no state, made visible to the agent with broadcast()',
  height: 176,
  code: [
    'export function startCheckout(total: number) {',
    "  broadcast('checkout started', { total }, 'CheckoutButton');",
    '  redirectToPayment(); // changes no state',
    '}',
    "wait_for_event({ cursor, source: 'broadcast' })",
  ],
  headings: [
    { x: 12, y: 14, text: 'your app' },
    { x: 230, y: 14, text: 'the server' },
    { x: 460, y: 14, text: 'the agent' },
  ],
  tiles: [
    { id: 'button', x: 12, y: 26, width: 184, label: 'CheckoutButton' },
    { id: 'store', x: 12, y: 112, width: 184, label: 'redux/Shop' },
    { id: 'event', x: 230, y: 66, width: 198, label: 'broadcast/checkout started' },
    { id: 'agent', x: 460, y: 66, width: 168, label: 'calls' },
  ],
  wires: [
    { id: 'write', d: 'M104 72 L104 112' },
    { id: 'send', d: 'M196 49 C214 49 212 89 230 89' },
    { id: 'stateSend', d: 'M196 135 C214 135 212 96 230 96' },
    { id: 'call', d: 'M460 98 L428 98' },
    { id: 'answer', d: 'M428 80 L460 80' },
  ],
  frames: [
    {
      caption:
        'The agent clicks Pay. The app hands over to a payment page and changes no state, so no event follows. Without a word from the app, that reads like a click that never arrived.',
      line: 2,
      tiles: {
        button: { value: 'Pay', state: 'flash' },
        store: { value: 'unchanged', state: 'dim', note: 'no write', notePlace: 'below' },
        event: { value: 'nothing', state: 'dim', label: 'events after the cursor' },
        agent: { value: 'wait_for_event', state: 'stale', note: 'timedOut', notePlace: 'below' },
      },
      dim: ['write', 'stateSend', 'send'],
      lit: ['call'],
    },
    {
      caption:
        'broadcast() says so. It is an event of its own kind, with the payload as its action and the origin you named, and it changes nothing get_state returns.',
      line: 1,
      tiles: {
        button: { value: 'Pay', state: 'flash' },
        store: { value: 'unchanged', state: 'dim' },
        event: { value: '{ total: 40 }', state: 'flash', note: 'origin CheckoutButton', notePlace: 'below' },
        agent: { value: 'waiting' },
      },
      pulses: ['send'],
      dim: ['write', 'stateSend'],
    },
    {
      caption:
        'wait_for_event with source: "broadcast" returns at the next one. The agent knows the click worked, and what it handed over.',
      line: 4,
      tiles: {
        button: { value: 'Pay' },
        store: { value: 'unchanged', state: 'dim' },
        event: { value: '{ total: 40 }', state: 'lit' },
        agent: { value: 'wait_for_event', state: 'flash', note: 'checkout started', notePlace: 'below' },
      },
      pulses: ['call', 'answer'],
      dim: ['write', 'stateSend'],
    },
  ],
};
