import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "Rocket State vs. Zustand" says of its capture holds, and these files are the ones the
 * capture ran: selectors and pods render the same components and a bare hook renders all five,
 * the selectors that compute run where pods do not, a selector that returns a new object loops
 * and useShallow fixes it, the bridge renders the banner once, and one coupon is one event in the
 * store and three for pods. The session is left off here (its switch is replaced).
 */
vi.mock('rocket-state/devtools', () => ({ rocketStateReduxDevTools: { enable: () => undefined } }));

interface Event {
  type: string;
  origin?: string;
  action?: { type: string };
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
    '../../../docs/.vitepress/theme/blog/articles/rocket-state-vs-zustand/captured/capture.json',
  ),
) as {
  capturedWith: { release: string };
  runs: Record<'counts' | 'pitfall' | 'bridge' | 'coupon', Run>;
};

/** The counts run's line for a variant and a write: which components ran, and the computing calls. */
function countOf(variant: string, write: string): { ran: string; computeCalls: number } {
  const line =
    capture.runs.counts.screen.find((each) => each.startsWith(`${variant} | ${write} |`)) ?? '';
  const [, , ran, calls] = line.split(' | ');
  return {
    ran: ran.replace('ran: ', ''),
    computeCalls: Number(calls.replace('computeCalls: ', '')),
  };
}

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('renders the same components with selectors as with pods, and all five with a bare hook', () => {
    const writes = [
      'add an item',
      'apply coupon ORBIT10',
      'rename the user',
      'toggle the theme',
      'apply ORBIT10 again (same value)',
    ];
    for (const write of writes) {
      expect(countOf('A', write).ran, write).toBe(countOf('C', write).ran);
      expect(countOf('B', write).ran, write).toBe(
        'CartBadge, Total, CouponField, UserName, ThemeLabel',
      );
    }
    expect(countOf('A', 'rename the user').ran).toBe('UserName');
    expect(countOf('A', 'apply ORBIT10 again (same value)').ran).toBe('none');
  });

  it('runs the two computing selectors once each on a rename, and no computing function in pods', () => {
    expect(countOf('A', 'rename the user').computeCalls).toBe(2);
    expect(countOf('C', 'rename the user').computeCalls).toBe(0);
  });

  it('loops on a selector that returns a new object, and shows 1 ORBIT10 with useShallow and with pods', () => {
    const [loop, shallow, pods] = capture.runs.pitfall.screen;
    expect(loop).toContain('Maximum update depth exceeded');
    expect(loop).toContain(
      'first error: The result of getSnapshot should be cached to avoid an infinite loop',
    );
    expect(shallow).toContain('screen: 1 ORBIT10 | first error: none');
    expect(pods).toContain('screen: 1 ORBIT10 | first error: none');
  });

  it('renders the banner once through the bridge, and copies the pod back into the store', () => {
    const [, renamed, back] = capture.runs.bridge.screen;
    expect(renamed).toBe(
      'store: rename to Grace | screen: Hello, Grace | {"Greeting":2,"Banner":1}',
    );
    expect(back).toContain('store.theme: light');
  });

  it('reports one coupon as one store event with no action, and three pod events', () => {
    const events =
      capture.runs.coupon.calls.find((call) => call.tool === 'wait_for_event')?.result.events ?? [];
    expect(events.map((event) => event.type)).toEqual([
      'zustand/ZustandCart',
      'pod/PodCart',
      'computedPod/PodTotal',
      'usePodValue/Total label',
    ]);
    const [store, cart, total, label] = events;
    expect(store.action).toBeUndefined();
    expect(store.changes).toEqual([{ path: 'ZustandCart.coupon', before: '', after: 'ORBIT10' }]);
    expect(cart.origin).toBe('CouponForm');
    expect(total).toMatchObject({
      triggeredBy: ['PodCart.coupon'],
      changes: [{ path: 'PodTotal', before: 40, after: 36 }],
    });
    expect(label.triggeredBy).toEqual(['PodTotal']);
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

  it('prints what the bridge did, as the capture holds it', async () => {
    expect(await printedBy('./bridge.tsx')).toEqual(capture.runs.bridge.screen);
  });

  it('prints the totals the coupon run showed', async () => {
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    vi.resetModules();
    const app =
      (await import('./coupon-both-routes.tsx')) as typeof import('./coupon-both-routes.tsx');
    await app.applyCoupon('ORBIT10');
    expect(printed).toEqual(capture.runs.coupon.screen);
  });
});

describe('the stored benchmark rows the article reads', () => {
  interface Metric {
    id: string;
    kind: string;
    rocket: { mean: number };
    libraries: Record<string, { stat: { mean: number }; result: { verdict: string } }>;
  }
  const { metrics } = JSON.parse(readHere('../../../benchmarks/comparison.json')) as {
    metrics: Metric[];
  };
  const ofKind = (kind: string) => metrics.filter((metric) => metric.kind === kind);

  it('has Rocket State the lowest mean of every library on every speed row', () => {
    for (const metric of ofKind('duration')) {
      for (const other of Object.values(metric.libraries)) {
        expect(metric.rocket.mean, metric.id).toBeLessThanOrEqual(other.stat.mean);
      }
    }
  });

  it('is ahead of Zustand on every speed row and every memory row but ready memory', () => {
    for (const metric of [...ofKind('duration'), ...ofKind('memory')]) {
      const verdict = metric.libraries.zustand.result.verdict;
      expect(verdict, metric.id).toBe(metric.id === '21_ready-memory' ? 'behind' : 'ahead');
    }
  });

  it('has Zustand the lower mean on every startup and size row', () => {
    for (const metric of [...ofKind('startup'), ...ofKind('size')]) {
      expect(metric.libraries.zustand.stat.mean, metric.id).toBeLessThan(metric.rocket.mean);
    }
  });
});
