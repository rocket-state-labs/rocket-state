import { compactJson } from '../../visuals/compactJson.ts';
import type { ConsoleData, DrawingData, MatrixCell, MatrixData, VisualData } from '../../visuals/types.ts';
import { carriesSeen, JOTAI, LIBRARIES, NEXT, REMOVE, seenHeldOf, seenReadOf, statusesOf, stepsOf, type Library, type WishlistEvent } from './story.ts';

/** The article's visuals, by the id its Markdown names them with (`<BlogVisual id="wishlist.clicks" />`). */
const FROM_CAPTURE = 'Captured from the MCP server built from this repository, one run per library';

const lines: DrawingData = {
  kind: 'drawing',
  component: 'ThreeLines',
  title: 'Where each library draws its line',
  alt: 'Three panels show where MobX, Jotai and Valtio each draw the line around the state they announce, with the seen set outside it.',
  source: "Conceptual, from each library's documentation and the adapters' pages",
  markdown: [
    'Conceptual. The same wishlist (`items`, `count`, `seen`) three times:',
    '- **MobX**: one line around `items` and `count`, the observables, inside the action that wrote them; `seen` is outside, never made observable.',
    '- **Jotai**: a line around each atom; `Seen` is an atom of its own, changed in place, so no line is crossed.',
    '- **Valtio**: one line around the whole proxy; `seen`, a `Set` of the language, is inside it but sealed: Valtio keeps it as it is.',
  ].join('\n'),
  steps: [
    { caption: 'One wishlist, built three times.' },
    { caption: 'Each library announces changes inside a different line.' },
    { caption: 'A write inside the line becomes an event. The seen set is outside it.' },
  ],
};

/** What one user action left in one library, in a matrix cell: `2 events, \`Add\``. */
function cellOf(library: Library, step: number): MatrixCell {
  const { events } = stepsOf(library.run)[step];
  if (events.length === 0) return { text: 'no event' };
  const count = `${events.length} event${events.length === 1 ? '' : 's'}`;
  const action = events[0].action?.type;
  const named = action === undefined ? 'no action' : `\`${action}\``;
  if (step !== NEXT) return { text: `${count}, ${named}` };
  return { text: events.some(carriesSeen) ? `${count}, + \`seen\`` : `${count}, \`Seen\` unchanged` };
}

const actions = stepsOf(LIBRARIES[0].run).map((step) => step.action);
const litLibraries = LIBRARIES.map((library, index) => ({ library, index })).filter(({ library }) => stepsOf(library.run)[NEXT].events.some(carriesSeen));

const clicks: MatrixData = {
  kind: 'matrix',
  title: 'The same five actions, three traces',
  alt: 'A grid of the five wishlist actions against MobX, Jotai and Valtio, with the events each returned, none at the fourth.',
  source: FROM_CAPTURE,
  corner: 'Library',
  columns: actions,
  rows: LIBRARIES.map((library) => ({ label: library.name, cells: actions.map((_, step) => cellOf(library, step)) })),
  steps: [
    { caption: 'The same first action leaves a different trace in each.', rows: 3, columns: 1 },
    { caption: 'Each library tells the agent a different amount.', rows: 3, columns: 3 },
    { caption: 'The fourth action, a change in place: no event in any of the three.', rows: 3, columns: 4 },
    { caption: 'The quiet write rode in on the next event, or it did not.', rows: 3, columns: 5, lit: litLibraries.map(({ index }) => index) },
  ],
};

const quiet: DrawingData = {
  kind: 'drawing',
  component: 'QuietWrite',
  title: 'The write nobody announced',
  alt: 'The app holds the seen set while the script still reads an empty one, until the next event in MobX and Valtio and not at all in Jotai.',
  source: 'Captured: what each app printed from inside itself, and what get_state returned in the same run',
  markdown: LIBRARIES.map((library) => {
    const held = seenHeldOf(library.run);
    const read = seenReadOf(library);
    return `- **${library.name}**: after the quiet write the app held ${JSON.stringify(held[0])} and the script read ${JSON.stringify(read[1])}; after the next add, ${JSON.stringify(held[1])} and ${JSON.stringify(read[2])}.`;
  }).join('\n'),
  steps: [{ caption: 'The click made no event.' }, { caption: 'MobX and Valtio carry it in. Jotai waits for a write.' }],
};

/** A Jotai event as the console shows it: its type, its action and its changes, a line each. */
function consoleLines(event: WishlistEvent, isLast: boolean): string[] {
  const close = isLast ? ' }' : ' },';
  return [
    `  { "type": ${JSON.stringify(event.type)},`,
    `    "action": ${compactJson(event.action)},`,
    '    "changes": [',
    ...(event.changes ?? []).map((change, index, all) => `      ${compactJson(change)}${index === all.length - 1 ? `]${close}` : ','}`),
  ];
}

const removal = stepsOf(JOTAI.run)[REMOVE];
const removalLines = ['{ "events": [', ...removal.events.flatMap((event, index) => consoleLines(event, index === removal.events.length - 1)), `], "timedOut": ${String(removal.timedOut)} }`];
const removedLine = removalLines.findIndex((line) => line.includes('"removed": true'));
const labels = statusesOf(JOTAI.run)[0].labels.map(({ label, source }) => ({ label, source }));

const agentConsole: ConsoleData = {
  kind: 'console',
  title: 'The script asks Jotai',
  alt: 'A console with a status call listing three Jotai labels and a wait_for_event call returning two events for one removal, the removed item lit.',
  source: FROM_CAPTURE,
  prompt: 'Remove the fuel cell and tell me what changed.',
  note: 'Calls made by a script, not by a model.',
  entries: [
    {
      tool: 'status',
      args: '{}',
      lines: ['{ "connected": true, "labels": [', ...labels.map((label, index) => `    ${compactJson(label)}${index === labels.length - 1 ? '' : ','}`), '] }'],
      trimmed: 'the cursor and the counts left out',
    },
    {
      tool: 'wait_for_event',
      args: compactJson({ ...removal.args, since: '…' }),
      lines: removalLines,
      lit: [removedLine, removedLine + 1],
      trimmed: 'ids, times and the cursor left out',
    },
  ],
  steps: [
    { caption: 'The question the script stands in for.', calls: 0 },
    { caption: `status: ${labels.length} labels, one per atom the adapter was handed.`, calls: 1 },
    { caption: `wait_for_event: one write, ${removal.events.length} events, one per atom it changed.`, calls: 2 },
    { caption: 'The item taken out: a before, and no after.', calls: 2, isLit: true },
  ],
};

export const VISUALS: Record<string, VisualData> = {
  lines,
  clicks,
  quiet,
  console: agentConsole,
};

