import type { AgentFlowScript } from './flowScript';

/**
 * `/agent/troubleshooting`: no event followed the click, and `status` answers the questions
 * that tell why, one field at a time, before anyone reads code. The fields are the ones
 * `status` returns (`src/mcp/statusView.ts`).
 */
export const missingFlow: AgentFlowScript = {
  title: 'no event after the click',
  description: 'The fields of status that tell why no event followed an action',
  height: 254,
  code: [
    "wait_for_event({ cursor, label: 'Shop' }) // timedOut: true",
    'status()',
  ],
  headings: [
    { x: 12, y: 14, text: 'the agent' },
    { x: 300, y: 14, text: 'what status says' },
  ],
  tiles: [
    { id: 'agent', x: 12, y: 104, width: 200, label: 'calls' },
    { id: 'running', x: 300, y: 26, width: 328, label: 'running' },
    { id: 'connected', x: 300, y: 84, width: 328, label: 'connected' },
    { id: 'labels', x: 300, y: 142, width: 328, label: 'labels' },
    { id: 'filters', x: 300, y: 200, width: 328, label: 'notMatching' },
  ],
  wires: [
    { id: 'running', d: 'M212 120 C256 120 256 49 300 49' },
    { id: 'connected', d: 'M212 124 C256 124 256 107 300 107' },
    { id: 'labels', d: 'M212 131 C256 131 256 165 300 165' },
    { id: 'filters', d: 'M212 136 C256 136 256 223 300 223' },
  ],
  frames: [
    {
      caption:
        'The click was made and no event followed. Before reading any code, the agent asks status, whose answer tells the reasons apart.',
      line: 0,
      tiles: {
        agent: { value: 'wait_for_event', state: 'stale', note: 'timed out', notePlace: 'below' },
        running: { value: '?', state: 'dim' },
        connected: { value: '?', state: 'dim' },
        labels: { value: '?', state: 'dim' },
        filters: { value: '?', state: 'dim' },
      },
      dim: ['running', 'connected', 'labels', 'filters'],
    },
    {
      caption:
        'Is the server listening? running: false means it was stopped: start_server, or start the command again.',
      line: 1,
      tiles: {
        agent: { value: 'status', state: 'lit' },
        running: { value: 'true', state: 'flash' },
        connected: { value: '?', state: 'dim' },
        labels: { value: '?', state: 'dim' },
        filters: { value: '?', state: 'dim' },
      },
      pulses: ['running'],
      dim: ['connected', 'labels', 'filters'],
    },
    {
      caption:
        'Is an app reporting? connected: false means the app never reached this port: the app and the command must name the same one.',
      line: 1,
      tiles: {
        agent: { value: 'status', state: 'lit' },
        running: { value: 'true' },
        connected: { value: 'true', state: 'flash' },
        labels: { value: '?', state: 'dim' },
        filters: { value: '?', state: 'dim' },
      },
      pulses: ['connected'],
      dim: ['labels', 'filters'],
    },
    {
      caption:
        'Is the label there? A store is listed once connected, a pod after its first write. Missing means it was never connected, or a filter of the app leaves it out.',
      line: 1,
      tiles: {
        agent: { value: 'status', state: 'lit' },
        running: { value: 'true' },
        connected: { value: 'true' },
        labels: { value: 'Shop · Ui', state: 'flash' },
        filters: { value: '?', state: 'dim' },
      },
      pulses: ['labels'],
      dim: ['filters'],
    },
    {
      caption:
        'All there, and still nothing? On a timeout, notMatching counts the events the filters of the call left out. Here one arrived: widen the filters, the app did act.',
      line: 0,
      tiles: {
        agent: { value: 'wait_for_event', state: 'lit' },
        running: { value: 'true' },
        connected: { value: 'true' },
        labels: { value: 'Shop · Ui' },
        filters: { value: '1 event left out', state: 'flash' },
      },
      pulses: ['filters'],
    },
  ],
};
