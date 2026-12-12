import capture from './captured/capture.json' with { type: 'json' };
import { inWords, type Capture, type CapturedRun } from '../capture.ts';

/**
 * The story of "React Context vs. External State Management", as its capture tells it: the
 * render counts the seven setups printed for each write (`renders`), for 200 readers of the
 * user name (`scale`), for a badge of the number of lines (`lines`) and for the reader's own
 * file (`try-it`), and the event a labelled hook's click reported (`agent`). The cover, the
 * visuals and every count in the text are read from here.
 */
export const CAPTURE = capture as unknown as Capture;
const RUNS: Record<string, CapturedRun> = CAPTURE.runs;

export const READERS = ['ThemeLabel', 'UserName', 'CartBadge'] as const;
export type Reader = (typeof READERS)[number];

export interface SetupCounts {
  id: string;
  title: string;
  /** Renders of each reader after the write, in the order of `READERS`. */
  readers: number[];
  footer: number;
  /** Setup 4's memo children, under each reader. */
  memoChildren?: number[];
}

export interface WriteCounts {
  id: string;
  what: string;
  setups: SetupCounts[];
}

/** The tables `renders.tsx` printed: `## cart: one item added to the cart`, then a row per setup. */
function writesOf(screen: string[]): WriteCounts[] {
  const writes: WriteCounts[] = [];
  for (const line of screen) {
    const heading = /^## (\w+): (.+)$/.exec(line);
    if (heading !== null) {
      writes.push({ id: heading[1], what: heading[2], setups: [] });
      continue;
    }
    const row = /^(\d) (.+?) \| (\d+) \| (\d+) \| (\d+) \| (\d+)(?:\s+\(memo children: (\d+) \| (\d+) \| (\d+)\))?$/.exec(line);
    if (row === null) continue;
    const setup: SetupCounts = {
      id: row[1],
      title: row[2],
      readers: [Number(row[3]), Number(row[4]), Number(row[5])],
      footer: Number(row[6]),
    };
    if (row[7] !== undefined) setup.memoChildren = [Number(row[7]), Number(row[8]), Number(row[9])];
    writes[writes.length - 1].setups.push(setup);
  }
  return writes;
}

export const WRITES = writesOf(RUNS.renders.screen);

export function writeOf(id: string): WriteCounts {
  const found = WRITES.find((write) => write.id === id);
  if (found === undefined) throw new Error(`renders.tsx printed no write "${id}"`);
  return found;
}

export function setupOf(writeId: string, setupId: string): SetupCounts {
  const found = writeOf(writeId).setups.find((setup) => setup.id === setupId);
  if (found === undefined) throw new Error(`No setup ${setupId} for "${writeId}"`);
  return found;
}

/** How many readers rendered at all for a write in one setup, and how many renders in all. */
export const readersRendered = (setup: SetupCounts) => setup.readers.filter((count) => count > 0).length;
export const rendersOf = (setup: SetupCounts) => setup.readers.reduce((sum, count) => sum + count, 0);

/** `100` from `## burst: 100 cart additions, each its own event`. */
export const BURST_ADDITIONS = Number(/^(\d+)/.exec(writeOf('burst').what)?.[1] ?? Number.NaN);

/** The 200-reader test, one line per setup: `cart write -> 200 of 200 readers rendered; rename -> 200`. */
export const SCALE = RUNS.scale.screen.map((line) => {
  const parts = /^(\d) .+?: cart write -> (\d+) of (\d+) readers rendered; rename -> (\d+)$/.exec(line);
  if (parts === null) throw new Error(`scale.tsx printed an unexpected line: ${line}`);
  return { id: parts[1], cartWrite: Number(parts[2]), readers: Number(parts[3]), rename: Number(parts[4]) };
});
export const scaleOf = (id: string) => SCALE.find((row) => row.id === id) ?? SCALE[0];

/** The line-count badge, one line per setup. */
export const LINES = RUNS.lines.screen.map((line) => {
  const parts = /^(.+?): fuel cell quantity (\d+) -> (\d+): LineCount badge ran (\d+)x \(its memo child (\d+)x\), quantity reader ran (\d+)x; screen "(\d+) lines/.exec(line);
  if (parts === null) throw new Error(`lines.tsx printed an unexpected line: ${line}`);
  return {
    setup: parts[1],
    before: Number(parts[2]),
    after: Number(parts[3]),
    badge: Number(parts[4]),
    memoChild: Number(parts[5]),
    quantityReader: Number(parts[6]),
    lineCount: Number(parts[7]),
  };
});

/** What try-it.tsx printed, by its setup: `{ ThemeLabel: 1, CartBadge: 1 }`. */
export const TRY_IT = RUNS['try-it'].screen.map((line) => {
  const parts = /^(.+?): one cart write rendered ThemeLabel (\d+)x, CartBadge (\d+)x$/.exec(line);
  if (parts === null) throw new Error(`try-it.tsx printed an unexpected line: ${line}`);
  return { setup: parts[1], themeLabel: Number(parts[2]), cartBadge: Number(parts[3]) };
});

export const AGENT: CapturedRun = RUNS.agent;

/** The cart write in one context and in pods: the numbers the cover counts up to. */
export const CART_ONE_CONTEXT = setupOf('cart', '1');
export const CART_PODS = setupOf('cart', '7');
export const BURST_ONE_CONTEXT = setupOf('burst', '1');
export const BURST_PODS = setupOf('burst', '7');

const contextLines = LINES[0];
const memoChildLines = LINES[1];
const zustandLines = LINES[2];
const podLines = LINES[3];

/** The figures the article's sentences read (`<Fact name="reactContext.burstOneContext" />`). */
export const FACTS: Record<string, string> = {
  oneContextReaders: String(readersRendered(CART_ONE_CONTEXT)),
  routePlain: String(readersRendered(setupOf('route', '1'))),
  routeMemo: String(readersRendered(setupOf('route', '2'))),
  splitReaders: String(readersRendered(setupOf('cart', '5'))),
  splitRoute: String(readersRendered(setupOf('route', '5'))),
  additions: inWords(BURST_ADDITIONS),
  burstOneContext: inWords(rendersOf(BURST_ONE_CONTEXT)),
  burstSplit: inWords(rendersOf(BURST_PODS)),
  footer: String(Math.max(...WRITES.flatMap((write) => write.setups.map((setup) => setup.footer)))),
  scaleReaders: inWords(scaleOf('1').readers),
  scaleCartOneContext: inWords(scaleOf('1').cartWrite),
  scaleCartSplit: inWords(scaleOf('5').cartWrite),
  scaleRename: inWords(scaleOf('5').rename),
  linesContext: String(contextLines.badge),
  linesMemoBadge: String(memoChildLines.badge),
  linesMemoChild: String(memoChildLines.memoChild),
  linesZustand: String(zustandLines.badge),
  linesPods: String(podLines.badge),
  linesQuantityBefore: String(contextLines.before),
  linesQuantityAfter: String(contextLines.after),
  react: CAPTURE.capturedWith.libraries.react,
  zustand: CAPTURE.capturedWith.libraries.zustand,
  node: CAPTURE.capturedWith.node,
  release: CAPTURE.capturedWith.release,
};
