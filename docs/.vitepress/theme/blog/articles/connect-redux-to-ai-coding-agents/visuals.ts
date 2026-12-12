import { DEFAULT_MCP_HOST, DEFAULT_MCP_PORT } from '../../../../../../src/mcp/wire';
import type { DrawingData, FlowData, MatrixData, VisualData } from '../../visuals/types.ts';
import { CART_ADDED, IN_PLACE, REFRESHED, REPORTER_FIRST, REPORTER_LAST, SIGNED_IN, THUNKED } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="reduxConnect.lanes" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const flow: FlowData = {
  kind: 'flow',
  title: 'Who talks to whom',
  alt: 'A diagram of an app with a Redux reporter sending events to a local MCP server that a client reads, with no tool that writes back into the store.',
  columns: ['Your app', 'On your machine', 'Your agent'],
  parties: [
    { id: 'store', label: 'Shop', detail: 'Redux, with reduxReporter', column: 0, row: 0 },
    { id: 'server', label: 'rocket-state mcp', detail: `${DEFAULT_MCP_HOST}:${DEFAULT_MCP_PORT}`, column: 1, row: 0, isOurs: true },
    { id: 'client', label: 'Claude Code', detail: 'or Cursor, Codex', column: 2, row: 0 },
  ],
  links: [
    { from: 'store', to: 'server', label: `${CART_ADDED.type}, ${CART_ADDED.action?.type ?? ''}` },
    { from: 'client', to: 'server', label: 'status, wait_for_event' },
    { from: 'server', to: 'store', label: 'no tool writes to the store', isAbsent: true },
  ],
  steps: [
    { caption: 'A click or a test acts in the app, and the reporter sends the action and the new state to the server on your machine.', links: 1 },
    { caption: 'The client asks what happened since its cursor, and the server answers with the event.', links: 2 },
    { caption: 'No tool writes to your app: nothing goes back into the store. A browser tool, a test or you makes the change.', links: 3 },
  ],
};

const fields: DrawingData = {
  kind: 'drawing',
  component: 'EventFields',
  title: 'An event, read field by field',
  alt: `A terminal showing the real event for ${CART_ADDED.action?.type ?? ''} with callouts naming its type, its action and each path it changed.`,
  source: FROM_CAPTURE,
  markdown: `The \`wait_for_event\` result holds one event. \`type\` (\`${CART_ADDED.type}\`) says which library and which store; \`action\` is what the reducers received, payload included; each entry of \`changes\` is a path that holds another value. If the badge still shows 0, the store is right and the fault is in the component.`,
  steps: [
    { caption: 'The call: wait for what happened since the cursor, with the changes.' },
    { caption: 'type: which library, and which store.' },
    { caption: 'action: what the reducers received, payload included.' },
    { caption: 'changes[0]: a new item at index 0. It has only an after.' },
    { caption: 'changes[1]: the total, before and after.' },
    { caption: 'If the badge still shows 0, the store is right and the fault is in the component.' },
  ],
};

const refusedFirst = REPORTER_FIRST[1];

const lanes: DrawingData = {
  kind: 'drawing',
  component: 'TwoLanes',
  title: 'The reporter before and after a refusing middleware',
  alt: 'Two middleware lanes show that a reporter placed before a refusing middleware reports an action the reducers never saw, and a reporter placed last does not.',
  source: FROM_CAPTURE,
  markdown: `Two stores, each sent \`cart/added\` for \`fuel-cell\`, then for \`antenna\`; a middleware refuses the second. With the reporter first, ${REPORTER_FIRST.length} events: the second, \`${String(refusedFirst?.action?.payload)}\`, with no changes. With the reporter last, ${REPORTER_LAST.length} event. Both carts hold only \`fuel-cell\`.`,
  steps: [
    { caption: 'The first add passes in both lanes, and both report it.' },
    { caption: 'Reporter first: the second add is reported, then refused.' },
    { caption: 'Reporter last: refused before the reporter, never reported.' },
    { caption: 'Both carts hold one item. Only one lane told the truth about it.' },
  ],
};

const leaves: DrawingData = {
  kind: 'drawing',
  component: 'WhatLeaves',
  title: 'What leaves the app',
  alt: 'A boundary diagram showing a token under a named key redacted, a bare string payload passing through, and an actionSanitizer removing it.',
  source: `${FROM_CAPTURE}, with synthetic values`,
  markdown: `\`${SIGNED_IN.action?.type ?? ''}\` crosses with its token replaced by \`{ "__type": "Redacted" }\`, because it sits under a key the list names. \`${REFRESHED.action?.type ?? ''}\` carries the bare string and crosses as written. With an \`actionSanitizer\`, the refresh crosses as its type alone.`,
  steps: [
    { caption: 'A token under the key accessToken is redacted before it leaves.' },
    { caption: 'A bare token string has no key, and leaves as written.' },
    { caption: 'An actionSanitizer drops the payload: only the type leaves.' },
  ],
};

const noEvent: MatrixData = {
  kind: 'matrix',
  title: 'No event, or no changes: which cause?',
  alt: 'A grid of three Redux-specific readings, what our run showed for each, and what each means.',
  source: 'The middle column: captured from the MCP server built from this repository',
  corner: 'What you read',
  columns: ['What our run showed', 'What it means'],
  rows: [
    {
      label: 'No event for the thunk',
      cells: [
        { text: `${THUNKED.length} event, \`${THUNKED[0]?.action?.type ?? ''}\`, for the action it dispatched` },
        { text: 'A thunk is a function, not an action: read the actions it dispatches' },
      ],
    },
    {
      label: 'An event with no `changes`',
      cells: [
        { text: `\`${refusedFirst?.action?.type ?? ''}\` \`${String(refusedFirst?.action?.payload)}\` with no changes` },
        { text: 'The reporter sits before a middleware that refused it, or no reducer handled it' },
      ],
    },
    {
      label: '`changedInPlace: true`',
      cells: [
        { text: `\`${IN_PLACE.type}\`, \`changedInPlace: ${String(IN_PLACE.changedInPlace)}\`` },
        { text: 'A reducer changed the state in place' },
      ],
    },
  ],
  steps: [
    { caption: 'A thunk is not an event. The action it dispatched is.', rows: 1, columns: 2, lit: [0] },
    { caption: 'An event with no changes: refused after it was reported, or handled by no reducer.', rows: 2, columns: 2, lit: [1] },
    { caption: 'changedInPlace: a reducer mutated the state, and subscribers were not told.', rows: 3, columns: 2, lit: [2] },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  flow,
  fields,
  lanes,
  leaves,
  noEvent,
};
