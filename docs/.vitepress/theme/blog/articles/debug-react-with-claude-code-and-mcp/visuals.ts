import type { CapturedEvent } from '../capture.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, TimelineData, TimelineRun, VisualData } from '../../visuals/types.ts';
import { whoTalksToWhom } from '../../visuals/whoTalksToWhom.ts';
import { AFTER_EVENTS, answerOf, BEFORE_CALLS, BEFORE_EVENTS, BROKE, FIXED, TOTAL_AFTER, TOTAL_BEFORE, totalChange } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="cc.events" />`). */
const FROM_SESSION = 'Recorded by hand from a Claude Code session: its built-in browser tools and the rocket-state MCP server';

function runOf(events: CapturedEvent[], lastPage: string, label?: string): TimelineRun {
  return {
    label,
    events: events.map((event, index) => ({
      at: event.msSinceSessionStart,
      label: event.action?.type ?? event.type,
      // The total is what the story follows: the other changes are in the article's transcript
      changes: (event.changes ?? [])
        .filter((change) => change.path === 'Cart.totalCents')
        .map((change) => `${JSON.stringify(change.before)} → ${JSON.stringify(change.after)}`),
      // The page was read before the first click and after the last: only the last is under an event
      badge: index === events.length - 1 ? lastPage : 'page not read',
      isCulprit: label !== 'After' && index === events.length - 1,
    })),
  };
}

/** The axis runs from a little before the first click of either run to a little after the last. */
const firstAt = Math.min(BEFORE_EVENTS[0].msSinceSessionStart, AFTER_EVENTS[0].msSinceSessionStart);
const lastAt = Math.max(BROKE.msSinceSessionStart, FIXED.msSinceSessionStart);
const AXIS_START = Math.floor((firstAt - 1000) / 1000) * 1000;
const AXIS_END = Math.ceil((lastAt + 600) / 1000) * 1000;
const [brokeFrom, brokeTo] = totalChange(BROKE);

const events: TimelineData = {
  kind: 'timeline',
  title: 'Three clicks, and the totalCents each one wrote',
  alt: `A timeline of three cart events showing the total going ${BEFORE_EVENTS.map((event) => totalChange(event)[1]).join(', ')}, with the coupon untouched in the last one.`,
  source: FROM_SESSION,
  unit: 'ms',
  from: AXIS_START,
  to: AXIS_END,
  runs: [runOf(BEFORE_EVENTS, TOTAL_BEFORE)],
  steps: [
    { caption: 'Each click is one named write.', reached: [1] },
    { caption: `Follow the total: ${BEFORE_EVENTS.slice(0, 2).map((event) => totalChange(event)[1]).join(', then ')}.`, reached: [2] },
    { caption: `The last write takes it from ${brokeFrom} to ${brokeTo}, and leaves the coupon alone.`, reached: [3], focus: 2 },
  ],
};

const versions: TimelineData = {
  kind: 'timeline',
  title: 'Before and after the fix: the totalCents of each click',
  alt: `Before the fix the last event moves the cart total to ${brokeTo} and the page shows ${TOTAL_BEFORE}; after it the event moves it to ${totalChange(FIXED)[1]} and the page shows ${TOTAL_AFTER}.`,
  source: FROM_SESSION,
  unit: 'ms',
  from: AXIS_START,
  to: AXIS_END,
  runs: [runOf(BEFORE_EVENTS, TOTAL_BEFORE, 'Before'), runOf(AFTER_EVENTS, TOTAL_AFTER, 'After')],
  steps: [
    { caption: `Before: the write that broke it, ${brokeFrom} to ${brokeTo}.`, reached: [3, 0] },
    { caption: `After: the same clicks, and the right total, ${totalChange(FIXED)[1]}.`, reached: [3, 3] },
    { caption: 'One line: sumCents(items) became priced(items, cart.coupon).', reached: [3, 3], focus: 2 },
  ],
};

/** A recorded answer, shortened: its cursor and time left out, an added item shown by its id. */
function eventLines(event: CapturedEvent): string[] {
  return [
    `{ "events": [{ "action": ${compactJson(event.action)},`,
    ...(event.changes ?? []).map((change, index, all) => {
      const opening = index === 0 ? '  "changes": [' : '               ';
      const after = change.after as { id?: string } | undefined;
      const shown = typeof after === 'object' && after?.id !== undefined ? { ...change, after: { id: after.id } } : change;
      const text = compactJson(shown).replace(/ \}( \})$/, ', … }$1');
      return `${opening}${after?.id !== undefined ? text : compactJson(change)}${index === all.length - 1 ? '] }] }' : ','}`;
    }),
  ];
}

const status = answerOf<{ connected: boolean; app: string; eventsHeld: number; labels: Array<{ label: string; source: string }> }>(
  BEFORE_CALLS.find((call) => call.tool === 'status') ?? BEFORE_CALLS[0],
);
const clicks = BEFORE_CALLS.filter((call) => call.tool === 'left_click');
const waits = BEFORE_CALLS.filter((call) => call.tool === 'wait_for_event');
const lastRead = BEFORE_CALLS.filter((call) => call.tool === 'read_page').pop();
const lastWait = waits[waits.length - 1];
const brokeLines = eventLines(BROKE);

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The session, call by call',
  alt: `A Claude Code session's console: a status call, three clicks each followed by wait_for_event, and the last event, which moved the total to ${brokeTo}, lit; then the page, which reads ${TOTAL_BEFORE}.`,
  source: FROM_SESSION,
  prompt: 'The prompt of this session was not recorded.',
  note: 'A Claude Code session, built-in browser tools. Recorded by hand.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [`{ "connected": ${compactJson(status.connected)}, "app": ${compactJson(status.app)}, "eventsHeld": ${compactJson(status.eventsHeld)},`, `  "labels": ${compactJson(status.labels.map(({ label, source }) => ({ label, source })))} }`],
      trimmed: 'the rest of status left out',
    },
    {
      tool: 'left_click',
      args: clicks[clicks.length - 1].args,
      lines: [],
      trimmed: `the ${clicks.length - 1} clicks before it, each with its wait_for_event, are shown in the article`,
    },
    {
      tool: 'wait_for_event',
      args: lastWait.args.replace(/"since":"[^"]*"/, '"since":"…"'),
      lines: brokeLines,
      lit: [0, brokeLines.length],
      trimmed: "the event's id and time, the item's name and price, and the cursor left out",
    },
    {
      tool: 'read_page',
      args: '',
      lines: lastRead?.lines.slice(-3) ?? [],
      trimmed: 'the three buttons left out',
    },
  ],
  steps: [
    { caption: 'The session made every call itself; the prompt it was given was not recorded.', calls: 0 },
    { caption: 'status: the app is connected, and the cart has reported.', calls: 1 },
    { caption: 'Then it clicked with the browser tools, and waited for what each click did.', calls: 2 },
    { caption: `The last write moved the total from ${brokeFrom} to ${brokeTo}.`, calls: 3, isLit: true },
    { caption: `The page agrees with the store: ${TOTAL_BEFORE}. The store is wrong, not the screen.`, calls: 4 },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  flow: whoTalksToWhom({ client: 'Claude Code', library: 'Zustand', store: 'Cart', browserTool: "Claude Code's browser" }),
  events,
  versions,
  console: agentConsole,
};
