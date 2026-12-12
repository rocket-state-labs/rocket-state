import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "React Context vs. External State Management" says of its capture holds, and these files
 * are the ones the capture ran: each prints again what the capture says it printed, and the
 * counts are the ones the article's sentences and drawings read. Run as a production build would
 * for the agent's app, so nothing reports anywhere.
 */
interface Run {
  app: string;
  screen: string[];
  calls: Array<{ tool: string; result: { events?: Array<Record<string, unknown>> } }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/react-context-vs-external-state-management/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };

/** The rows of one write's table: setup id to [ThemeLabel, UserName, CartBadge, Footer]. */
function tableOf(write: string): Record<string, number[]> {
  const screen = capture.runs.renders.screen;
  const start = screen.findIndex((line) => line.startsWith(`## ${write}:`));
  const rows: Record<string, number[]> = {};
  for (const line of screen.slice(start + 2, start + 9)) {
    const [head, ...cells] = line.split(' | ');
    rows[head.slice(0, 1)] = cells.map((cell) => Number.parseInt(cell, 10));
  }
  return rows;
}

async function printedBy(app: string): Promise<string[]> {
  const printed: string[] = [];
  vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
  await import(app);
  return printed;
}

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('renders every reader in setups 1 to 4 and one in 5 to 7, for each of the three writes', () => {
    for (const write of ['theme', 'rename', 'cart']) {
      const rows = tableOf(write);
      for (const setup of ['1', '2', '3', '4'])
        expect(rows[setup].slice(0, 3), `${write} ${setup}`).toEqual([1, 1, 1]);
      for (const setup of ['5', '6', '7']) {
        expect(
          rows[setup].slice(0, 3).reduce((sum, count) => sum + count, 0),
          `${write} ${setup}`,
        ).toBe(1);
      }
    }
  });

  it('renders three readers for a route change with a plain value and none with useMemo, or after', () => {
    const rows = tableOf('route');
    expect(rows['1'].slice(0, 3)).toEqual([1, 1, 1]);
    for (const setup of ['2', '3', '4', '5', '6', '7'])
      expect(rows[setup].slice(0, 3)).toEqual([0, 0, 0]);
  });

  it('counts 300 reader renders against 100 over the burst, and never renders the footer', () => {
    const rows = tableOf('burst');
    expect(rows['1'].slice(0, 3)).toEqual([100, 100, 100]);
    expect(rows['7'].slice(0, 3)).toEqual([0, 0, 100]);
    for (const write of ['theme', 'rename', 'cart', 'route', 'burst']) {
      for (const row of Object.values(tableOf(write))) expect(row[3]).toBe(0);
    }
    expect(capture.runs.renders.screen).toContain(
      "cross-check: 0 readers where the <Profiler> count and the reader's own count disagreed",
    );
  });

  it('runs the lines badge through a context and not through a selector', () => {
    const badges = capture.runs.lines.screen.map((line) =>
      /LineCount badge ran (\d)x \(its memo child (\d)x\), quantity reader ran (\d)x/
        .exec(line)
        ?.slice(1)
        .map(Number),
    );
    expect(badges).toEqual([
      [1, 0, 1],
      [1, 0, 1],
      [0, 0, 1],
      [0, 0, 1],
    ]);
  });

  it('reports the click on a labelled hook with its origin, action and path', () => {
    const waited = capture.runs.agent.calls.find((call) => call.tool === 'wait_for_event');
    expect(waited?.result.events?.[0]).toMatchObject({
      type: 'useReducer/Cart',
      origin: 'AddButton',
      action: { type: 'added', item: 'fuel-cell' },
      changes: [{ path: 'Cart[0]', after: 'fuel-cell' }],
    });
  });
});

describe('the files of the article', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('print what the capture printed', async () => {
    for (const run of ['renders', 'scale', 'lines']) {
      expect(capture.runs[run].app).toMatch(new RegExp(`/${run}\\.tsx$`));
      expect(await printedBy(`./${run}.tsx`), run).toEqual(capture.runs[run].screen);
      vi.restoreAllMocks();
    }
  });

  it("click the agent's shop as the capture did, with the session off in production", async () => {
    const environment = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    const app = await import('./agent-app.tsx');
    await app.clickAdd();
    process.env.NODE_ENV = environment;
    expect(printed).toEqual(capture.runs.agent.screen);
  });

  // Last: the reader's file makes a page of its own
  it("print, from the reader's own file, what the article shows", async () => {
    expect(await printedBy('./try-it.tsx')).toEqual(capture.runs['try-it'].screen);
  });
});
