import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "Rocket State vs. Legend-State" says of its capture holds, and these files are the ones
 * the capture ran: the three apps run the same component bodies for every write, a plain .get()
 * subscribes nothing, a held object changes under you in Legend-State and not in Rocket State,
 * the three save the same setting, the adapter reports Legend-State with no action and a pod adds
 * an origin and its trigger, and a refused save is reported with its pending change and its error.
 * The session is left off here.
 */
vi.mock('rocket-state/devtools', () => ({ rocketStateReduxDevTools: { enable: () => undefined } }));

interface Event {
  type: string;
  origin?: string;
  action?: unknown;
  triggeredBy?: string[];
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  app: string;
  screen: string[];
  calls: Array<{ tool: string; result: { events?: Event[] } }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/rocket-state-vs-legend-state/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };
const resultsOf = (run: Run, tool: string) =>
  run.calls.filter((call) => call.tool === tool).map((call) => call.result);

/** The counts run's lines of one library, by step: `rows: 3 | titles: 3 | other: ...`. */
function countsOf(library: string): string[] {
  return capture.runs.counts.screen
    .filter((line) => line.startsWith(library))
    .map((line) => line.split(' | ').slice(2).join(' | '));
}
/** The same, without the title leaves: which component bodies ran, and what committed. */
const bodiesOf = (library: string) =>
  countsOf(library).map((line) => line.replace(/ \| titles: [^|]*/, ''));

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('ran the same component bodies in the three apps, write by write', () => {
    expect(countsOf('Rocket State')).toHaveLength(11);
    expect(bodiesOf('Legend-State 2')).toEqual(bodiesOf('Rocket State'));
    expect(bodiesOf('Legend-State 3')).toEqual(bodiesOf('Rocket State'));
    expect(countsOf('Rocket State')[10]).toBe('rows: - | titles: - | other: -');
    expect(countsOf('Rocket State')[7]).toBe(
      'rows: - | titles: - | other: commit:List, commit:Remaining, render:Remaining',
    );
  });

  it('differed in one title leaf only: the removal, in Legend-State 3', () => {
    const differing = countsOf('Legend-State 3').flatMap((line, index) =>
      line === countsOf('Rocket State')[index] ? [] : [index + 1],
    );
    expect(differing).toEqual([8]);
    expect(countsOf('Legend-State 2')).toEqual(countsOf('Rocket State'));
  });

  it('subscribes nothing with a plain .get(), and observer() does in Legend-State', () => {
    const [rocket, legend, legend3] = capture.runs.naive.screen;
    expect(rocket).toContain('renders: none');
    expect(legend).toContain('renders: render:Observed');
    expect(legend3).toContain('renders: render:Observed');
  });

  it('keeps a held object in Rocket State and changes it in Legend-State', () => {
    const [rocket, legend, legend3] = capture.runs.snapshots.screen;
    expect(rocket).toContain(
      'before.user.name = Ada; after === before: false; after.user === before.user: false; after.settings === before.settings: true',
    );
    for (const line of [legend, legend3]) {
      expect(line).toContain(
        'before.user.name = Grace; after === before: true; after.user === before.user: true',
      );
    }
  });

  it('saves the same setting in the three, and reads it back', () => {
    for (const line of capture.runs.persist.screen.slice(0, 3))
      expect(line).toMatch(/\| \{"theme":"light","fontSize":14\}$/);
    for (const line of capture.runs.persist.screen.slice(3)) expect(line).toMatch(/\| light$/);
  });

  it('reports the Legend-State cart with no action, and the pod with an origin and its trigger', () => {
    const [cart, wishlist] = resultsOf(capture.runs.agent, 'wait_for_event');
    const legendCart = (cart.events ?? []).find((event) => event.type === 'legend/Cart (Legend)');
    expect(legendCart?.action).toBeUndefined();
    expect(legendCart?.changes).toEqual([
      { path: 'Cart (Legend).items[1]', after: { id: 'fuel-cell', qty: 1 } },
    ]);
    const [pod, badge] = wishlist.events ?? [];
    expect(pod).toMatchObject({ type: 'pod/Wishlist (pod)', origin: 'WishlistButton' });
    expect(badge).toMatchObject({
      type: 'satellite/WishlistBadge',
      triggeredBy: ['Wishlist (pod).items'],
    });
  });

  it('reports the synced load with its origin, and the refused save with its pending change and error', () => {
    const [listed] = resultsOf(capture.runs.synced, 'list_events');
    expect((listed.events ?? []).find((event) => event.origin === 'sync')?.changes).toEqual([
      { path: 'Todos.items[0]', after: 'Check the fuel' },
    ]);
    const [waited] = resultsOf(capture.runs.synced, 'wait_for_event');
    const paths = (waited.events ?? []).flatMap((event) =>
      (event.changes ?? []).map((change) => change.path),
    );
    expect(paths).toContain('Todos sync.numPendingSets');
    expect(paths).toContain('Todos sync.error');
  });
});

describe('the apps of the article', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function printedBy(app: string): Promise<string[]> {
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    vi.resetModules();
    await import(app);
    return printed;
  }

  it('prints the counts the capture holds', async () => {
    expect(await printedBy('./render-counts.tsx')).toEqual(capture.runs.counts.screen);
  });

  it('prints what a held object does, as the capture holds it', async () => {
    expect(await printedBy('./snapshots.ts')).toEqual(capture.runs.snapshots.screen);
  });
});
