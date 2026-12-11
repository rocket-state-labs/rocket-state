import { afterEach, describe, it, vi } from 'vitest';
import { sampleOf } from '../docs/.vitepress/theme/landing/stores/storeEvents';
import { rocketStateMcp } from '../src/adapters';
import { cursorOnceReported, expectEventAfter } from './helpers/homeStores';
import { startMcpServerUnderTest } from './helpers/mcpServer';

/**
 * The home page's code section, for Recoil: the reporter it shows is rendered in a
 * `<RecoilRoot>`, the atom written, and the event read back from a real server. Recoil runs on
 * React 18 whatever React is installed (`adapters.recoil.react18.ts`), in a document of its
 * own made before React DOM loads (`provideDocument`).
 */
const reactOn18 = await vi.hoisted(async () => {
  const { provideDocument } = await import('./helpers/homeStores');
  await provideDocument();
  return (await import('./adapters.recoil.react18')).loadRecoilOnReact18();
});
vi.mock('react', () => ({ ...reactOn18.React, default: reactOn18.React }));
vi.mock('recoil', () => reactOn18.Recoil);
vi.mock('rocket-state/adapters/recoil', () => import('../src/adapters/recoil/index'));

const { cartState, ReportState } =
  await import('../docs/.vitepress/theme/landing/stores/samples/recoil');

const cleanups: Array<() => void> = [];

afterEach(() => {
  cleanups
    .splice(0)
    .reverse()
    .forEach((cleanup) => cleanup());
});

describe("the home page's code section shows what the server really holds", () => {
  it('for Recoil', async () => {
    const sample = sampleOf('recoil');
    const server = await startMcpServerUnderTest();
    const { React, Recoil, createRoot } = reactOn18;
    let setCart: (update: (items: string[]) => string[]) => void = () => {};
    function Writer() {
      setCart = Recoil.useSetRecoilState(cartState);
      Recoil.useRecoilValue(cartState);
      return null;
    }
    rocketStateMcp.enable({ name: 'Orbit Supply', port: server.port });
    const root = createRoot(document.createElement('div'));
    React.act(() =>
      root.render(
        React.createElement(
          Recoil.RecoilRoot,
          null,
          React.createElement(ReportState),
          React.createElement(Writer),
        ),
      ),
    );
    cleanups.push(() => {
      React.act(() => root.unmount());
      rocketStateMcp.disable();
      void server.stop();
    });
    const cursor = await cursorOnceReported(server, sample.event.type);

    React.act(() => setCart((items) => [...items, 'fuel-cell']));

    await expectEventAfter(server, cursor, sample.event);
  });
});
