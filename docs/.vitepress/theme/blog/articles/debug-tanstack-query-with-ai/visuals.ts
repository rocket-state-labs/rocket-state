import { DEFAULT_MCP_HOST } from '../../../../../../src/mcp/wire';
import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, FlowData, VisualData } from '../../visuals/types.ts';
import { badgeOf, FACTS, RUNS, TYPO, waitsOf, type CacheEvent } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="tanstackDebug.traces" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository';

const traces: DrawingData = {
  kind: 'drawing',
  component: 'ThreeTraces',
  title: 'Three faults, three traces',
  alt: 'Three event strips for a stale stock count: a refused reservation, an invalidation that matched no query, and a refetch that returned the old count.',
  source: `${FROM_CAPTURE}, one run per row`,
  markdown: `The badge read ${badgeOf(RUNS.soldOut)}, ${badgeOf(RUNS.typo)} and ${badgeOf(RUNS.lagging)} after the click in the three runs. Refused: the mutation went pending, then error. Matched nothing: pending, \`invalidateQueries\` with \`matched: 0\`, then success, and no event for the stock query. Old count: \`matched: 1\`, then the stock query's invalidate, fetch and success, then the mutation's success.`,
  steps: [
    { caption: 'The screen cannot tell them apart.' },
    { caption: 'Each leaves a different trace.' },
    { caption: 'Now read this one: an invalidation that matched nothing.' },
  ],
};

const typoTimeline: DrawingData = {
  kind: 'drawing',
  component: 'TypoTimeline',
  title: 'The real timeline of the typo',
  alt: 'A timeline where the reserve mutation succeeds, an invalidation matches zero queries, and the stock query lane stays empty while the badge reads 12.',
  source: FROM_CAPTURE,
  markdown: `At ${FACTS.pendingMs} ms the mutation went pending. At ${FACTS.typoMs} ms the server accepted, and \`invalidateQueries\` named \`["stocks"]\` and matched 0 queries. The stock query's lane has no event, and the badge read ${badgeOf(RUNS.typo)}.`,
  steps: [
    { caption: `${FACTS.pendingMs} ms: the click runs the mutation.` },
    { caption: `${FACTS.typoMs} ms: the server accepts, and the invalidation names a key nothing has.` },
    { caption: "The stock query's lane has no event: nothing asked it to refetch." },
  ],
};

const outcomes: DrawingData = {
  kind: 'drawing',
  component: 'ThreeOutcomes',
  title: 'Typo, old count, fixed',
  alt: 'Three event timelines for the same click: a mistyped key with an empty stock lane, a refetch that changes nothing, and a fixed key where the count goes from 12 to 11.',
  source: `${FROM_CAPTURE}, one run per timeline`,
  markdown: `The same click in three runs. Typo: \`matched: 0\`, no stock event, badge ${badgeOf(RUNS.typo)}. Old count: \`matched: 1\`, the stock query's invalidate, fetch and success with no data change, badge ${badgeOf(RUNS.lagging)}. Fixed: \`matched: 1\`, invalidate, fetch and a success that changed the count, badge ${badgeOf(RUNS.fixed)}.`,
  steps: [
    { caption: 'Typo: the invalidation matched nothing, and the stock lane is empty.' },
    { caption: 'Old count: the refetch ran, and answered 12 where the write said 11. Open this request in a network tool.' },
    { caption: 'Fixed: the refetch ran and changed the count.' },
    { caption: 'Same click. What the stock lane holds tells the three apart.' },
  ],
};

/** The click's events as the console shows them: type and action on a line, the first change under it. */
function eventLines(events: CacheEvent[]): { lines: string[]; lit: [number, number] } {
  const lines = ['{ "events": ['];
  let lit: [number, number] = [0, 0];
  events.forEach((event, index) => {
    const start = lines.length;
    const end = index === events.length - 1 ? ' }' : ' },';
    lines.push(`  { "type": ${JSON.stringify(event.type)},`, `    "action": ${compactJson(event.action)}${end}`);
    if (event.action?.matched === 0) lit = [start, lines.length];
  });
  lines.push('] }');
  return { lines, lit };
}

const typoStatus = RUNS.typo.calls.find((call) => call.tool === 'status')?.result as { connected: boolean; labels: Array<{ label: string; source: string }> };
const listed = eventLines(TYPO);
const typoWaitArgs = RUNS.typo.calls.find((call) => call.tool === 'wait_for_event')?.args ?? {};

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'What the cache did',
  alt: 'A console with the question, a status call and a wait_for_event call, and the invalidateQueries event that matched no query lit.',
  source: FROM_CAPTURE,
  prompt: `I reserved a fuel cell and the badge still says ${badgeOf(RUNS.typo)}. What did the cache do?`,
  note: 'Calls made by a script, not by a model.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: [
        `{ "connected": ${compactJson(typoStatus.connected)}, "labels": [`,
        ...typoStatus.labels.map(({ label, source }, index) => `    ${compactJson({ label, source })}${index === typoStatus.labels.length - 1 ? ' ] }' : ','}`),
      ],
      trimmed: 'the rest of status left out',
    },
    { tool: 'wait_for_event', args: compactJson({ ...typoWaitArgs, since: '…' }), lines: listed.lines, lit: listed.lit, trimmed: 'ids, times and changes left out' },
  ],
  steps: [
    { caption: 'The question, from the screen.', calls: 0 },
    { caption: 'status: the app is connected, and the client reports its queries, mutations and calls.', calls: 1 },
    { caption: "wait_for_event: the click's events, in order.", calls: 2 },
    { caption: 'The invalidation matched 0 queries, and no stock event follows.', calls: 2, isLit: true },
  ],
};

const flow: FlowData = {
  kind: 'flow',
  title: 'What the adapter reads, and what a network tool reads',
  alt: 'A diagram in which an adapter listens to the query cache and reports to a local server, while a separate network tool covers the request to the back end.',
  source: 'A diagram of how the parts connect, not a capture',
  columns: ['Your app', 'On your machine', 'Your agent'],
  parties: [
    { id: 'cache', label: 'QueryClient', detail: 'with reportQueryClient', column: 0, row: 0 },
    { id: 'server', label: 'rocket-state mcp', detail: DEFAULT_MCP_HOST, column: 1, row: 0, isOurs: true },
    { id: 'agent', label: 'coding agent', detail: 'the MCP client', column: 2, row: 0 },
    { id: 'network', label: 'a network tool', detail: 'Playwright or DevTools MCP', column: 1, row: 1 },
    { id: 'api', label: 'your server', detail: 'answers the request', column: 2, row: 1 },
  ],
  links: [
    { from: 'cache', to: 'server', label: 'what the cache did' },
    { from: 'agent', to: 'server', label: 'status, wait_for_event' },
    { from: 'network', to: 'api', label: 'request and response' },
  ],
  steps: [
    { caption: 'What the cache did: the adapter reports it to the server on your machine.', links: 1 },
    { caption: 'The agent reads it there, without a screenshot.', links: 2 },
    { caption: 'The request and its answer are read in a network tool, beside the cache events.', links: 3 },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  traces,
  typoTimeline,
  outcomes,
  console: agentConsole,
  flow,
};

