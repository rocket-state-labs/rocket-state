import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "The Best MCP Servers for React and TypeScript Developers" says of its capture holds, and
 * these files are the ones the capture ran: the button stays on "Saving..." after a 503, the state
 * shows the save starting and nothing after it, and the fix brings the button back. The apps are
 * run as a production build would run them, so nothing reports anywhere.
 */
interface Event {
  type: string;
  action?: { type: string };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  app: string;
  screen: string[];
  calls: Array<{ tool: string; result: { events?: Event[]; timedOut?: boolean; state?: unknown } }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/best-mcp-servers-for-react-and-typescript/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<'stuck' | 'fixed', Run> };

const waitsOf = (run: Run) =>
  run.calls.filter((call) => call.tool === 'wait_for_event').map((call) => call.result);
const stateOf = (run: Run) => run.calls.find((call) => call.tool === 'get_state')?.result.state;

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows the button stuck on Saving after the server answered 503', () => {
    expect(capture.runs.stuck.screen).toEqual([
      'screen: button "Add to cart"',
      'screen: button "Saving..." (disabled)',
      'network: POST /api/cart {"item":"fuel-cell"} -> 503',
    ]);
  });

  it('has one event for the click, then nothing, and the status left on saving', () => {
    const [first, second] = waitsOf(capture.runs.stuck);
    expect(first.events).toHaveLength(1);
    expect(first.events?.[0]).toMatchObject({
      type: 'zustand/Cart',
      action: { type: 'cart/saving' },
      changes: [{ path: 'Cart.status', before: 'idle', after: 'saving' }],
    });
    expect(second).toMatchObject({ events: [], timedOut: true });
    expect(stateOf(capture.runs.stuck)).toBe('saving');
  });

  it('shows the fix bringing the button back, with saving then saveFailed', () => {
    expect(capture.runs.fixed.screen.at(-2)).toBe('screen: button "Add to cart"');
    const [first] = waitsOf(capture.runs.fixed);
    expect(first.events?.map((event) => event.action?.type)).toEqual([
      'cart/saving',
      'cart/saveFailed',
    ]);
    expect(stateOf(capture.runs.fixed)).toBe('idle');
  });
});

describe('the app of the article', () => {
  const environment = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prints what the capture says the screen and the network showed', async () => {
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    const { clickAddToCart } = await import('./stuck-button.mjs');
    await clickAddToCart();
    expect(printed).toEqual(capture.runs.stuck.screen);
    process.env.NODE_ENV = environment;
  });

  it('differs from the fixed app by the fix alone', () => {
    const isMarker = (line: string) => /#(end)?region/.test(line);
    const bug = readHere('./stuck-button.mjs').split('\n');
    const fixed = readHere('./stuck-button-fixed.mjs').split('\n');
    const onlyFixed = fixed.filter((line) => !bug.includes(line) && !isMarker(line));
    expect(onlyFixed.map((line) => line.trim())).toEqual([
      '// stuck-button-fixed.mjs: an "Add to cart" button that says "Saving..." while the cart is saved, and a',
      "set({ status: 'idle' }, false, 'cart/saveFailed');",
    ]);
  });
});
