import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';
import type { WireBatch } from '../src/mcp/wire';
import type { StageApp } from '../docs/.vitepress/theme/hub/stage/runStage';
import { StageReader } from '../docs/.vitepress/theme/hub/stage/stageReader';

/**
 * Recoil's live stage (`docs/.vitepress/theme/libraries/recoil/`) shows what an agent reads of
 * its session, worked out in the browser by `StageReader`. Here every button of the stage's app
 * is pressed with the real session, the same requests go to the real server's store and to the
 * reader, and both must hold the same events: the stage shows only what the server would, and
 * the setup page's list of what to look for is what the server holds.
 *
 * Recoil runs on React 18 whatever React is installed (`adapters.recoil.react18.ts`), in a
 * document of its own made before React DOM loads (`provideDocument`), as the home page's
 * Recoil test does.
 */
const reactOn18 = await vi.hoisted(async () => {
  const { provideDocument } = await import('./helpers/homeStores');
  await provideDocument();
  return (await import('./adapters.recoil.react18')).loadRecoilOnReact18();
});
vi.mock('react', () => ({ ...reactOn18.React, default: reactOn18.React }));
vi.mock('react-dom/client', () => ({ createRoot: reactOn18.createRoot }));
vi.mock('recoil', () => reactOn18.Recoil);
// The stage's app imports the adapter as an app does; the site's build points that at `src/`
vi.mock('rocket-state/adapters/recoil', () => import('../src/adapters/recoil/index'));

const { createRecoilStageApp, QUOTE_ANSWER_MILLISECONDS } =
  await import('../docs/.vitepress/theme/libraries/recoil/recoilStageApp');

const STARTING_NUMBER = 5219;

let app: StageApp | undefined;

afterEach(() => {
  reactOn18.React.act(() => app?.stop());
  app = undefined;
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/** Hands every request the session makes to the real server's store and to the stage's reader. */
function receiveInBoth() {
  const server = new EventStore(STARTING_NUMBER);
  const reader = new StageReader(STARTING_NUMBER);
  const requests: WireBatch[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    const batch = JSON.parse(init.body) as WireBatch;
    requests.push(batch);
    const wantsState = server.receive(batch);
    reader.receive(batch);
    return { ok: !wantsState, status: wantsState ? 409 : 204 };
  });
  return { server, reader, requests };
}

/** Lets React render, the reporter look at the selectors, and the requests leave. */
async function settle(milliseconds = 20): Promise<void> {
  await reactOn18.React.act(async () => {
    await new Promise((resolve) => setTimeout(resolve, milliseconds));
  });
}

/** Clicks the stage's button whose text holds `label`, as a visitor does. */
async function press(appElement: HTMLElement, label: string): Promise<void> {
  const button = Array.from(appElement.querySelectorAll('button')).find((candidate) =>
    candidate.textContent?.includes(label),
  );
  expect(button, label).toBeDefined();
  reactOn18.React.act(() => button?.click());
  await settle();
}

describe("Recoil's live stage", () => {
  it('shows the events the server holds, for every button of its app', async () => {
    const { server, reader, requests } = receiveInBoth();
    rocketStateMcp.enable({ name: 'Orbit Supply' });
    const appElement = document.createElement('div');
    reactOn18.React.act(() => {
      app = createRecoilStageApp(() => {}, appElement);
    });
    await settle(QUOTE_ANSWER_MILLISECONDS + 100);

    // First the atoms read so far, then the selectors, after the render that computed them
    expect(requests[0].state).toBeDefined();
    expect(
      requests.flatMap((batch) => batch.events.map((event) => event.identify)).slice(0, 5),
    ).toEqual(['cart', 'coupon', 'session', 'cartTotal', 'shippingQuote']);

    for (const label of ['Add a fuel cell', 'Apply ORBIT10', 'Sign in']) {
      await press(appElement, label);
    }
    await settle(QUOTE_ANSWER_MILLISECONDS + 100);
    await press(appElement, 'Hide the summary');
    await press(appElement, 'Add a heat shield');
    await press(appElement, 'Show the summary');
    await press(appElement, 'Empty the cart');
    await settle(QUOTE_ANSWER_MILLISECONDS + 100);

    const listed = await callTool(server, 'list_events', { detail: 'changes', limit: 100 });
    expect(reader.readEvents()).toEqual(listed.events);
    // (So that the comparison is of something: every kind of event the stage shows is there)
    const events = listed.events as Array<Record<string, unknown>>;
    const text = JSON.stringify(events);
    expect(text).toContain('"after":{"__type":"Promise"}');
    expect(text).toContain('{"path":"cartTotal","before":40,"after":36}');
    expect(text).toContain('{"path":"session.user","before":null,"after":"ada"}');
    expect(text).not.toContain('tok_4f9c2e71');
    expect(text).not.toContain('"action"');
    expect(text).not.toContain('"origin"');
    expect(events.filter((event) => event.ended === true).map((event) => event.type)).toEqual([
      'recoil/cartTotal',
      'recoil/shippingQuote',
    ]);
    const state = await callTool(server, 'get_state', { path: 'session' });
    expect(state.state).toEqual({ user: 'ada', accessToken: { __type: 'Redacted' } });
  }, 20_000);

  it('shows what its app shows, as its buttons change it', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 204 }));
    rocketStateMcp.enable({ name: 'Orbit Supply' });
    const appElement = document.createElement('div');
    reactOn18.React.act(() => {
      app = createRecoilStageApp(() => {}, appElement);
    });
    await press(appElement, 'Add a heat shield');
    await settle(QUOTE_ANSWER_MILLISECONDS + 100);

    expect((app as StageApp).readView()).toEqual([
      { name: 'Cart', value: 'heat-shield' },
      { name: 'Total', value: '$120' },
      { name: 'Shipping', value: '$0' },
      { name: 'Coupon', value: 'none' },
      { name: 'Signed in', value: 'no' },
    ]);

    await press(appElement, 'Hide the summary');
    expect((app as StageApp).readView()[1]).toEqual({ name: 'Total', value: 'not read' });
  }, 20_000);
});
