import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "Why Your AI Coding Agent Keeps Failing to Fix the Same Bug" says of its capture holds, and
 * the shop is the one the capture ran: five bugs that each leave the badge at 0, the evidence that
 * tells them apart, and the two-bug app whose first patch leaves the screen unchanged. The shop is
 * run as a production build would run it, so nothing reports anywhere.
 */
interface Change {
  path: string;
  before?: unknown;
  after?: unknown;
}

interface Event {
  action?: { type: string };
  changedInPlace?: boolean;
  changes?: Change[];
}

interface Run {
  app: string;
  screen: string[];
  calls: Array<{ tool: string; result: Record<string, unknown> }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/why-your-ai-agent-keeps-failing-to-fix-the-same-bug/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };

const BUGS = ['noDispatch', 'wrongType', 'inPlace', 'staleCount', 'noSubscribe'] as const;

const resultOf = (run: Run, tool: string) =>
  run.calls.find((call) => call.tool === tool)?.result ?? {};
const waitedOf = (name: string) =>
  resultOf(capture.runs[name], 'wait_for_event') as { events: Event[]; timedOut: boolean };
const cartOf = (name: string) =>
  (resultOf(capture.runs[name], 'get_state') as { state: unknown }).state;
const finalBadgeOf = (name: string) => capture.runs[name].screen.at(-1);
const ADDED = [{ path: 'Shop.cart.items[0]', after: 'fuel-cell' }];

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows the badge at 0 after the click for each of the five bugs', () => {
    for (const bug of BUGS) expect(finalBadgeOf(bug), bug).toBe('screen: badge 0');
  });

  it('has no event for the handler that never dispatches, while the app stays connected', () => {
    expect(waitedOf('noDispatch')).toMatchObject({ events: [], timedOut: true });
    expect(cartOf('noDispatch')).toEqual({ items: [] });
    const statuses = capture.runs.noDispatch.calls.filter((call) => call.tool === 'status');
    expect(statuses.at(-1)?.result.connected).toBe(true);
  });

  it('has an event with no changes for the wrong action type', () => {
    const [event] = waitedOf('wrongType').events;
    expect(event.action?.type).toBe('cart/add');
    expect(event.changes).toBeUndefined();
    expect(cartOf('wrongType')).toEqual({ items: [] });
  });

  it('marks the change in place, with the item in the store', () => {
    const [event] = waitedOf('inPlace').events;
    expect(event.changedInPlace).toBe(true);
    expect(event.changes).toEqual(ADDED);
    expect(cartOf('inPlace')).toEqual({ items: ['fuel-cell'] });
  });

  it('gives the stale count and the missing subscription the same event, and different stores', () => {
    for (const bug of ['staleCount', 'noSubscribe']) {
      const [event] = waitedOf(bug).events;
      expect(event.action?.type, bug).toBe('cart/added');
      expect(event.changedInPlace, bug).toBeUndefined();
      expect(event.changes, bug).toEqual(ADDED);
    }
    expect(cartOf('staleCount')).toEqual({ items: ['fuel-cell'], count: 0 });
    expect(cartOf('noSubscribe')).toEqual({ items: ['fuel-cell'] });
  });

  it('shows the evidence moving one round before the screen does', () => {
    expect(waitedOf('round1').events).toHaveLength(0);
    expect(cartOf('round1')).toEqual({ items: [], count: 0 });
    expect(finalBadgeOf('round1')).toBe('screen: badge 0');
    expect(waitedOf('round2').events.map((event) => event.changes)).toEqual([ADDED]);
    expect(cartOf('round2')).toEqual({ items: ['fuel-cell'], count: 0 });
    expect(finalBadgeOf('round2')).toBe('screen: badge 0');
    expect(waitedOf('round3').events.map((event) => event.changes)).toEqual([ADDED]);
    expect(cartOf('round3')).toEqual({ items: ['fuel-cell'] });
    expect(finalBadgeOf('round3')).toBe('screen: badge 1');
  });
});

describe('the shop of the article', () => {
  let mountShop: (faults: string[]) => {
    badgeText: () => string;
    click: () => Promise<void>;
    unmount: () => void;
  };
  const environment = process.env.NODE_ENV;

  beforeAll(async () => {
    process.env.NODE_ENV = 'production';
    ({ mountShop } = await import('./shop-app.mjs'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function badgeAfterClick(faults: string[]): Promise<string> {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const shop = mountShop(faults);
    await shop.click();
    const badge = shop.badgeText();
    shop.unmount();
    return badge;
  }

  it('prints what the capture says its screen showed', async () => {
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    const shop = mountShop(['inPlace']);
    await shop.click();
    shop.unmount();
    expect(printed).toEqual(capture.runs.inPlace.screen);
  });

  it('shows 1 with no bug, and 0 with any one of the five', async () => {
    expect(await badgeAfterClick([])).toBe('1');
    for (const bug of BUGS) expect(await badgeAfterClick([bug]), bug).toBe('0');
  });

  it('moves the badge with each bug’s own patch, and with no other', async () => {
    for (const bug of BUGS) {
      for (const patch of BUGS) {
        const remaining = [bug].filter((name) => name !== patch);
        expect(await badgeAfterClick(remaining), `${bug} patched for ${patch}`).toBe(
          bug === patch ? '1' : '0',
        );
      }
    }
    process.env.NODE_ENV = environment;
  });
});
