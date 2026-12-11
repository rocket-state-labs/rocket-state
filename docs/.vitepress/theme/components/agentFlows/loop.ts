import type { AgentFlowScript } from './flowScript';

/**
 * `/agent/loop`: the loop the server describes to every client. `status` marks now, the agent
 * acts in the app, the store reports, `wait_for_event` returns what changed, `get_event` only
 * for more of one event. The event is the one the Redux adapter sends for a cart's `added`.
 */
export const loopFlow: AgentFlowScript = {
  title: 'the loop',
  description: 'The loop an agent works in: status, an action in the app, then wait_for_event with the cursor',
  height: 196,
  code: [
    'status()                                        // cursor: now',
    "click('Add to cart')                            // in the browser",
    "wait_for_event({ cursor, detail: 'changes' })   // what it did",
    'get_event({ id })                               // only for more',
  ],
  headings: [
    { x: 12, y: 14, text: 'the app' },
    { x: 236, y: 14, text: 'the server' },
    { x: 460, y: 14, text: 'the agent' },
  ],
  tiles: [
    { id: 'app', x: 12, y: 54, width: 176, label: 'Orbit Supply' },
    { id: 'server', x: 236, y: 54, width: 176, label: 'npx rocket-state mcp' },
    { id: 'agent', x: 460, y: 54, width: 168, label: 'calls' },
    { id: 'event', x: 236, y: 136, width: 176, label: 'after the cursor' },
    { id: 'cursor', x: 460, y: 136, width: 168, label: 'cursor' },
  ],
  wires: [
    { id: 'act', d: 'M544 54 C544 30 100 30 100 54' },
    { id: 'report', d: 'M188 77 L236 77' },
    { id: 'call', d: 'M460 86 L412 86' },
    { id: 'answer', d: 'M412 68 L460 68' },
    { id: 'hold', d: 'M324 100 L324 136' },
    { id: 'keep', d: 'M544 100 L544 136' },
  ],
  frames: [
    {
      caption: 'status. Among what it says, a cursor that marks now: whatever happens next comes after it.',
      line: 0,
      tiles: {
        app: { value: 'cart: 0 items' },
        server: { value: 'connected', state: 'lit' },
        agent: { value: 'status', state: 'lit' },
        cursor: { value: 'now', state: 'flash' },
      },
      hidden: ['event'],
      pulses: ['call', 'answer', 'keep'],
      cut: ['act', 'hold'],
    },
    {
      caption:
        'The agent acts in the app, through the browser or simulator it drives. No tool of the server changes the app: it reads.',
      line: 1,
      tiles: {
        app: { value: 'Add to cart', state: 'flash', note: 'a click', notePlace: 'below' },
        server: { value: 'connected' },
        agent: { value: 'click', state: 'lit' },
        cursor: { value: 'now', state: 'lit' },
      },
      hidden: ['event'],
      pulses: ['act'],
      cut: ['hold'],
    },
    {
      caption: 'The click dispatches an action and the store reports it. The server holds it as an event after the cursor.',
      line: 1,
      tiles: {
        app: { value: 'cart: 1 item', state: 'lit' },
        server: { value: 'eventsHeld 5', state: 'flash' },
        agent: { value: 'click' },
        event: { value: 'redux/Shop', state: 'flash' },
        cursor: { value: 'now', state: 'lit' },
      },
      pulses: ['report', 'hold'],
      dim: ['act'],
    },
    {
      caption:
        'wait_for_event with that cursor returns the moment the event arrives, and with detail: "changes" each value before and after. Two calls per action.',
      line: 2,
      tiles: {
        app: { value: 'cart: 1 item' },
        server: { value: 'eventsHeld 5' },
        agent: { value: 'wait_for_event', state: 'flash', note: 'total 0 → 40', notePlace: 'below' },
        event: { value: 'cart/added', state: 'lit', label: 'redux/Shop · its action' },
        cursor: { value: 'after it', state: 'lit' },
      },
      pulses: ['call', 'answer'],
      lit: ['hold'],
      dim: ['act'],
      cut: ['keep'],
    },
    {
      caption:
        'get_event only when one event needs a closer look: its whole action, and with include: "value" the whole value after it.',
      line: 3,
      tiles: {
        app: { value: 'cart: 1 item' },
        server: { value: 'eventsHeld 5' },
        agent: { value: 'get_event', state: 'lit' },
        event: { value: 'cart/added', state: 'flash', label: 'redux/Shop · in full' },
        cursor: { value: 'after it' },
      },
      pulses: ['call', 'hold', 'answer'],
      dim: ['act'],
      cut: ['keep'],
    },
  ],
};
