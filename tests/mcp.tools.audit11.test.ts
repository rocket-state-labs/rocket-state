import { describe, it, expect, vi, afterEach } from 'vitest';
import { launchPods, origin, pod, restorePods, satellite } from '../src';
import { rocketStateReduxDevTools } from '../src/devtools';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';
import { labelInPath, type WireBatch } from '../src/mcp/wire';

/** Labels of every shape, `Catalog.preview` beside a pod `Catalog` that has a field `preview`. */
const LABELS = [
  'Catalog',
  'Catalog.preview',
  'Cart total',
  'say "hi"',
  'Todos [main]',
  'end]',
  '1st shift',
  '["Catalog"]',
  '',
];

interface ReadablePod {
  get(): unknown;
  peek(): unknown;
  set(value: unknown): void;
}

/** Where a reader looks inside each pod: the root, a plain field, a position, a field that needs quoting. */
const PLACES: Array<(pod$: Record<string, unknown>) => ReadablePod> = [
  (pod$) => pod$ as unknown as ReadablePod,
  (pod$) => pod$.preview as ReadablePod,
  (pod$) => (pod$.rows as Record<number, ReadablePod>)[0],
  (pod$) => pod$['eu.west'] as ReadablePod,
];

async function readState(store: EventStore, path: string): Promise<unknown> {
  return (await callTool(store, 'get_state', { path })).state;
}

afterEach(() => {
  rocketStateReduxDevTools.disable();
  vi.unstubAllGlobals();
  restorePods();
});

describe('every path a tool returns reads back the value it names, whatever other labels exist', () => {
  it('for every label shape crossed with every place in a pod', async () => {
    const store = new EventStore(0);
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      store.receive(JSON.parse(init.body) as WireBatch);
      return { ok: true };
    });
    rocketStateReduxDevTools.enable({ mcp: {} });
    const watched: Array<{ watcher: string; place: ReadablePod }> = [];
    const pods = LABELS.map((label) => {
      const pod$ = pod({ preview: 0, rows: [0], 'eu.west': 0 }, { identify: label });
      PLACES.forEach((findPlace, index) => {
        const place = findPlace(pod$ as unknown as Record<string, unknown>);
        const watcher = `watch ${LABELS.indexOf(label)}-${index}`;
        watched.push({ watcher, place });
        satellite(() => void place.get(), { identify: watcher });
      });
      return pod$ as unknown as Record<string, unknown>;
    });

    // (Reported once first, so that the writes below are reported as the fields they change)
    for (const pod$ of pods) {
      (pod$.preview as ReadablePod).set(-1);
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
    let nextValue = 1;
    launchPods(() => {
      for (const pod$ of pods) {
        for (const findPlace of PLACES.slice(1)) {
          findPlace(pod$).set((nextValue += 1));
        }
      }
    }, origin('Write everywhere'));
    await new Promise((resolve) => setTimeout(resolve, 0));

    for (const { watcher, place } of watched) {
      const runs = store.events.filter((event) => event.identify === watcher);
      const [trigger] = runs[runs.length - 1].triggeredBy as string[];
      expect(await readState(store, trigger), `${watcher}: ${trigger}`).toEqual(place.peek());
    }
    // (Each write of the launch is reported with the pod's value then: the last one per path is now)
    const latestByPath = new Map(
      store.events
        .filter((event) => event.origin === 'Write everywhere')
        .flatMap((event) => event.changes)
        .map((change) => [change.path, change.after]),
    );
    expect(Array.from(latestByPath.keys())).toEqual(
      expect.arrayContaining([
        'Catalog.preview',
        'Catalog.rows[0]',
        '["Catalog.preview"]["eu.west"]',
        '[""].rows[0]',
      ]),
    );
    for (const [path, after] of latestByPath) {
      expect(await readState(store, path), path).toEqual(after);
    }
  });

  it('writes the field preview of Catalog as Catalog.preview, and the pod Catalog.preview quoted', async () => {
    const store = new EventStore(0);
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      store.receive(JSON.parse(init.body) as WireBatch);
      return { ok: true };
    });
    rocketStateReduxDevTools.enable({ mcp: {} });
    const catalog$ = pod({ preview: 'draft' }, { identify: 'Catalog' });
    const preview$ = pod({ summary: 'old' }, { identify: 'Catalog.preview' });
    catalog$.preview.set('in review');
    preview$.summary.set('older');
    await new Promise((resolve) => setTimeout(resolve, 0));

    catalog$.preview.set('published');
    preview$.summary.set('new');
    await new Promise((resolve) => setTimeout(resolve, 0));

    const paths = store.events.flatMap((event) => event.changes).map((change) => change.path);
    expect(paths.slice(-2)).toEqual(['Catalog.preview', '["Catalog.preview"].summary']);
    expect(await readState(store, 'Catalog.preview')).toBe('published');
    expect(await readState(store, '["Catalog.preview"].summary')).toBe('new');
  });
});

describe('labelInPath()', () => {
  it('quotes a label only when it holds a dot or a bracket, or is empty', () => {
    expect(labelInPath('Cart')).toBe('Cart');
    expect(labelInPath('Cart total')).toBe('Cart total');
    expect(labelInPath('Catalog.preview')).toBe('["Catalog.preview"]');
    expect(labelInPath('Todos [main]')).toBe('["Todos [main]"]');
    expect(labelInPath('')).toBe('[""]');
  });
});
