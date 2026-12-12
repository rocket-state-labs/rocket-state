import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import './domSetup.ts';
import { cartStore } from './cartStore.ts';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "The Complete Guide to Debugging Vibe-Coded Applications" says of its capture holds, and
 * these files are the ones the capture ran: the signed-out click changes nothing before the fix and
 * adds the fuel cell after it, the shop's test fails before and passes after, the variations show
 * what the article says they show, and the two shops differ by the guard line alone.
 */
interface Event {
  type: string;
  origin?: string;
  action?: Record<string, unknown>;
  changedInPlace?: boolean;
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  app: string;
  screen: string[];
  calls: Array<{ tool: string; args: Record<string, unknown>; result: Record<string, unknown> }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/debugging-vibe-coded-applications/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };

const waits = (run: Run) =>
  run.calls
    .filter((call) => call.tool === 'wait_for_event')
    .map((call) => call.result as { events: Event[]; timedOut: boolean });
const stateOf = (run: Run) => run.calls.find((call) => call.tool === 'get_state')?.result.state;

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows no event after the signed-out click, and an empty cart', () => {
    const { before } = capture.runs;
    expect(waits(before)[0]).toEqual(expect.objectContaining({ events: [], timedOut: true }));
    expect(stateOf(before)).toEqual(expect.objectContaining({ items: [], total: 0 }));
    expect(before.screen).toContain(
      'after the click: badge "Cart (0)", cart panel "Items: 0, total $0"',
    );
  });

  it('shows the fuel cell added and the total moved after the fix', () => {
    const [event] = waits(capture.runs.fixed)[0].events;
    expect(event.type).toBe('zustand/Cart');
    expect(event.changes?.map((change) => change.path)).toEqual(['Cart.items[0]', 'Cart.total']);
    expect(event.changes?.[1]).toEqual({ path: 'Cart.total', before: 0, after: 40 });
  });

  it('has the test fail before the fix and pass after it', () => {
    const screen = capture.runs.tests.screen.join('\n');
    const [before, after] = screen.split('# after the fix');
    expect(before).toMatch(/ℹ pass 1\nℹ fail 1/);
    expect(after).toMatch(/ℹ pass 2\nℹ fail 0/);
  });

  it('shows the four variations as the article tells them', () => {
    const [redux] = waits(capture.runs['redux-mutation'])[0].events;
    expect(redux).toEqual(expect.objectContaining({ type: 'redux/Shop', changedInPlace: true }));
    const [textPrice] = waits(capture.runs['text-price'])[0].events;
    expect(textPrice.changes).toContainEqual({ path: 'Cart.total', before: 0, after: '040' });
    const [mutated, copied] = waits(capture.runs['usestate-mutation']);
    expect(mutated.events).toEqual([]);
    expect(copied.events[0].origin).toBe('FixedCart');
    const [stored, broadcast] = waits(capture.runs['own-store'])[0].events;
    expect(stored.type).toBe('store/Cart');
    expect(broadcast).toEqual(
      expect.objectContaining({ type: 'broadcast/checkout started', origin: 'PayButton' }),
    );
  });
});

// The shops import no session (main.tsx's devtools.ts does), so rendering them here reports nothing
describe('the shop of the article', () => {
  afterEach(() => cartStore.setState(cartStore.getInitialState(), true));

  async function clickAddIn(shop: './Shop.tsx' | './Shop.before.tsx'): Promise<string> {
    const { act } = await import('react');
    const { createRoot } = await import('react-dom/client');
    const { App } = (await import(shop)) as typeof import('./Shop.tsx');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<App />));
    const button = [...container.querySelectorAll('button')].find((candidate) =>
      candidate.textContent?.includes('Fuel cell'),
    );
    await act(async () => {
      button?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const summary = container.querySelector('[data-testid=cart-summary]')?.textContent ?? '';
    await act(async () => root.unmount());
    container.remove();
    return summary;
  }

  it('ignores the signed-out click before the fix, and takes it after', async () => {
    expect(await clickAddIn('./Shop.before.tsx')).toBe('Items: 0, total $0');
    expect(await clickAddIn('./Shop.tsx')).toBe('Items: 1, total $40');
  });

  it('differs from the fixed shop by the guard line alone', () => {
    const isMarker = (line: string) => /#(end)?region/.test(line);
    const fixed = readHere('./Shop.tsx').split('\n');
    const before = readHere('./Shop.before.tsx').split('\n');
    const onlyBefore = before.filter((line) => !fixed.includes(line) && !isMarker(line));
    expect(onlyBefore.map((line) => line.trim())).toEqual([
      '// Shop.before.tsx: the shop as it was built, with the bug. Shop.tsx is the same file after the fix.',
      'if (!signedIn) return;',
    ]);
  });
});
