import { callOf } from '../capture.ts';
import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, MatrixData, MatrixRow, VisualData } from '../../visuals/types.ts';
import { FACTS, FAULT_RUNS, oneLine, quantityOf, searchOf, testsOf, totalOf, WALK, WALKTHROUGH, type Fault } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="loop.faults" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const layers: DrawingData = {
  kind: 'drawing',
  component: 'FourLayers',
  title: 'Four layers of evidence',
  alt: 'Four bands labelled code, tests, the page and state, each with the question it answers, the last lit orange.',
  source: 'Conceptual',
  markdown: [
    '1. **Code:** what is the program meant to do?',
    '2. **Tests:** does a case someone wrote still behave?',
    '3. **The page:** what does the user see, and what did the page log and request?',
    '4. **State:** which writes changed what the app remembers, in what order, and under what name?',
  ].join('\n'),
  steps: [
    { caption: 'Code says what the app is meant to do.' },
    { caption: 'Tests check what someone wrote down.' },
    { caption: 'The page shows what the user sees, logs and requests.' },
    { caption: 'State shows what changed in between, in order.' },
  ],
};

const ring: DrawingData = {
  kind: 'drawing',
  component: 'EightSteps',
  title: 'The whole loop',
  alt: 'A ring of eight steps from prompt to test with the state evidence step lit orange and a dotted shortcut around it.',
  source: 'Conceptual; the two calls are the agent guide\'s, "The loop and the tools"',
  markdown: [
    'Prompt, code (code), run (tests), interaction (the page), **state evidence** (state: `status`, then `wait_for_event`), hypothesis, patch (code), test (tests), and back to the prompt.',
    'Without a list of writes, a dotted shortcut runs from the interaction straight to a hypothesis.',
  ].join('\n\n'),
  steps: [
    { caption: 'Prompt, code, run, interaction: the layers you have feed these steps.' },
    { caption: 'Without a list of writes, you choose a store and a line to watch before the event.' },
    { caption: 'With one, the hypothesis names a write: status, then wait_for_event.' },
    { caption: 'The test stays. The next loop starts with more.' },
  ],
};

const reportCall = 'reportStore(couponStore.subscribe, couponStore.getSnapshot, { identify: \'Coupon\' })';

const coupon: DrawingData = {
  kind: 'drawing',
  component: 'CouponSession',
  title: 'The unobserved coupon, in one session',
  alt: `Five steps in one session: two clicks that produce no event, a call that connects the coupon, and a state reading of ${oneLine(WALK.couponState)} beside a page that still shows ${totalOf(WALK.pageStill)}.`,
  source: `${FROM_CAPTURE}; the page is our outline of jsdom, not a browser tool's output`,
  markdown: [
    `1. **Click Apply LAUNCH15:** the page reads Total ${totalOf(WALK.pageAfter)}; \`wait_for_event\` returns \`${oneLine({ events: WALK.couponWait.events, timedOut: WALK.couponWait.timedOut })}\`.`,
    `2. **Ask where 15 is:** \`find_in_state\` returns \`${oneLine({ matches: WALK.matches })}\`; \`status\` lists ${WALK.labelsBefore.join(', ')}.`,
    `3. **Click Remove (not wired):** the same answer, \`${oneLine({ events: WALK.removeWait.events, timedOut: WALK.removeWait.timedOut })}\`.`,
    `4. **Connect the coupon, one call:** \`${reportCall}\`; \`status\` lists ${WALK.labelsAfter.join(', ')}.`,
    `5. **Read it:** \`get_state\` for Coupon returns \`${oneLine(WALK.couponState)}\`, and the page still reads Total ${totalOf(WALK.pageStill)}.`,
  ].join('\n'),
  steps: [
    { caption: `Click Apply LAUNCH15: the page stays at ${totalOf(WALK.pageAfter)}, and no event came.` },
    { caption: `Ask where 15 is: no match, and one label, ${WALK.labelsBefore.join(', ')}.` },
    { caption: 'Click Remove, which is not wired: two different faults, one answer.' },
    { caption: 'One call connects the coupon, and a new label appears.' },
    { caption: 'The state is right. The screen is not.' },
  ],
};

/** A fault's cells: the test written for it, the page after the interaction, the events after it. */
function faultRow(fault: Fault, label: string): MatrixRow {
  const run = FAULT_RUNS[fault];
  const total = totalOf(run.page);
  const page: Record<Fault, string> = {
    lateAnswer: `box \`${searchOf(run.page).query}\`; list: ${searchOf(run.page).parts.join(', ')}`,
    staleCopy: `line \`${quantityOf(run.page)}\`, total \`${total}\``,
    outsideStore: `total still \`${total}\``,
    notWired: 'nothing changed',
    outsideStoreReported: `total still \`${total}\``,
  };
  const change = run.events[0]?.changes?.[0];
  const last = run.events[run.events.length - 1];
  let events = 'none: the wait timed out';
  if (fault === 'lateAnswer') {
    events = `${run.events.length} events; the last, for \`${(last.action as { forQuery?: string }).forQuery}\`, rewrites \`Shop.results\``;
  } else if (change !== undefined) {
    events = `one: \`${change.path}\` ${JSON.stringify(change.before)} to ${JSON.stringify(change.after)}`;
  }
  let test = 'fails';
  if (fault === 'lateAnswer') {
    const [one, two] = testsOf('lateAnswer').tests.filter((each) => each.name.startsWith('typing'));
    test = `one query ${one.passed ? 'passes' : 'fails'}, two queries ${two.passed ? 'pass' : 'fail'}`;
  }
  if (fault === 'outsideStoreReported') test = '(as outsideStore)';
  return { label, cells: [{ text: test }, { text: page[fault] }, { text: events }] };
}

const faults: MatrixData = {
  kind: 'matrix',
  title: 'Five runs against three kinds of evidence',
  alt: 'A grid of five faults against tests, the page and state events, where two faults share the same empty state result and a fifth turns it into an event.',
  source: `${FROM_CAPTURE}, one run for each row; the page is our outline of jsdom, not a browser tool's output`,
  corner: 'Fault',
  columns: ['Test written for the case', 'The page after (our outline)', 'State events after'],
  rows: [
    faultRow('lateAnswer', 'lateAnswer'),
    faultRow('staleCopy', 'staleCopy'),
    faultRow('outsideStore', 'outsideStore'),
    faultRow('notWired', 'notWired'),
    // (A break may fall inside the long name, so the label wraps on a narrow screen)
    faultRow('outsideStoreReported', 'outsideStore\u200bReported'),
  ],
  steps: [
    { caption: 'Tests first: where one failed, it named the case and not the cause.', rows: 5, columns: 1 },
    { caption: 'A test passed. The state named the write.', rows: 5, columns: 3, lit: [0] },
    { caption: 'No event. The same answer for two different faults.', rows: 5, columns: 3, lit: [2, 3] },
    { caption: 'One call made it observable.', rows: 5, columns: 3, lit: [4] },
  ],
};

const [couponWaitCall] = WALKTHROUGH.calls.filter((call) => call.tool === 'wait_for_event');
const statusResult = callOf(WALKTHROUGH, 'status').result as { connected: boolean; app: string; labels: Array<{ label: string; source: string; events: number }> };

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The worked example, call by call',
  alt: `A console with the request, a status call, a wait that timed out with no event, a search for 15 that found nothing, and after one reporting call, get_state returning ${oneLine(WALK.couponState)}.`,
  source: FROM_CAPTURE,
  prompt: `The total stays at ${FACTS.walkTotal} after Apply LAUNCH15 is clicked. Find out why.`,
  note: 'Calls made by a script, not by a model.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [`{ "connected": ${compactJson(statusResult.connected)}, "app": ${compactJson(statusResult.app)},`, `  "labels": ${compactJson(statusResult.labels.map(({ label, source }) => ({ label, source })))} }`],
      trimmed: 'the rest of status left out',
    },
    {
      tool: 'wait_for_event',
      args: compactJson({ detail: couponWaitCall.args.detail, settleMs: couponWaitCall.args.settleMs, timeoutMs: couponWaitCall.args.timeoutMs }),
      lines: [oneLine({ events: WALK.couponWait.events, timedOut: WALK.couponWait.timedOut })],
      trimmed: 'the cursor left out',
    },
    {
      tool: 'find_in_state',
      args: compactJson(callOf(WALKTHROUGH, 'find_in_state').args),
      lines: [oneLine({ matches: WALK.matches })],
      trimmed: 'the cursor left out',
    },
    {
      tool: 'get_state',
      args: compactJson(callOf(WALKTHROUGH, 'get_state').args),
      lines: [oneLine({ path: 'Coupon', state: WALK.couponState })],
      lit: [0, 1],
      trimmed: `after one change to the code: ${reportCall}`,
    },
  ],
  steps: [
    { caption: 'The request, as a person would make it.', calls: 0 },
    { caption: 'status: the app is connected, and it reports one label.', calls: 1 },
    { caption: 'The click, then wait_for_event: no event, and a timeout.', calls: 2 },
    { caption: 'find_in_state: nothing reported holds 15.', calls: 3 },
    { caption: `One call reports the coupon, and get_state reads it: ${oneLine(WALK.couponState)}, while the page reads ${FACTS.stillTotal}.`, calls: 4, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  layers,
  ring,
  coupon,
  faults,
  console: agentConsole,
};
