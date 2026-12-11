'use no memo';
// (The React Compiler run leaves this file as written: what it compiles imports
// `react/compiler-runtime`, which would be React 19's, and Recoil runs on React 18 here)

import { describe, it, expect, vi, afterEach } from 'vitest';
import * as React from 'react';
import {
  atom,
  selector,
  selectorFamily,
  waitForAll,
  RecoilRoot,
  useRecoilValue,
  useRecoilValueLoadable,
  useSetRecoilState,
  type RecoilValueReadOnly,
} from 'recoil';
import { rocketStateMcp } from '../src/adapters';
import { ReportRecoilState } from '../src/adapters/recoil';
import { captureRequests, eventTypes, untilSent } from './helpers/mcpRequests';
import { startMcpServerUnderTest } from './helpers/mcpServer';
import {
  createRecoilHarness,
  Reads,
  reportedState,
  ENDED,
  sentValues,
  Writer,
  type WriteToRoot,
} from './adapters.recoil.helpers';

// Recoil and the adapter run on React 18 whatever React is installed (`adapters.recoil.react18.ts`)
const reactOn18 = await vi.hoisted(async () =>
  (await import('./adapters.recoil.react18')).loadRecoilOnReact18(),
);
vi.mock('react', () => ({ ...reactOn18.React, default: reactOn18.React }));
vi.mock('recoil', () => reactOn18.Recoil);

const { act, render, unmountAll, isRecoilAtLeast, renderRoot } = createRecoilHarness(reactOn18);

afterEach(() => {
  unmountAll();
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/** Lets the reporter look at the selectors after the render, and the requests leave. */
const untilLookedAt = async () => {
  await untilSent();
  await untilSent();
};

// Recoil's nodes are known by their keys in the whole program, so each is made once
const priceAtom = atom({ key: 'price', default: 10 });
const quantityAtom = atom({ key: 'quantity', default: 2 });
const totalSelector = selector({
  key: 'total',
  get: ({ get }) => get(priceAtom) * get(quantityAtom),
});
const totalLabelSelector = selector({
  key: 'totalLabel',
  get: ({ get }) => `$${get(totalSelector)}`,
});
const isLargeOrderSelector = selector({
  key: 'isLargeOrder',
  get: ({ get }) => get(totalSelector) > 15,
});
/**
 * Whether a selector that is loading is known as one: before 0.2.0 Recoil keeps it with its
 * promise; from 0.5.0 the reporter is told which components read it. 0.2.0 to 0.4.1 do
 * neither (`useReportRecoilState.ts`), and a selector is not shown while it loads.
 */
const loadingIsKnown = !isRecoilAtLeast('0.2.0') || isRecoilAtLeast('0.5.0');
const loading = { __type: 'Promise' };

const neverReadSelector = selector({ key: 'neverRead', get: ({ get }) => get(priceAtom) + 1 });

/** A promise of the test's own, settled when the test says. */
function deferred<Value>() {
  let resolve: (value: Value) => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<Value>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function ReadsLoadable({ node }: { node: RecoilValueReadOnly<unknown> }) {
  const loadable = useRecoilValueLoadable(node);
  return <>{loadable.state === 'hasValue' ? JSON.stringify(loadable.contents) : loadable.state}</>;
}

describe('<ReportRecoilState selectors />', () => {
  it('reports every selector a component reads as it mounts, with the value it rendered', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { container } = renderRoot([totalSelector], { selectors: true });
    await untilLookedAt();

    expect(container.textContent).toBe('20');
    expect(sentValues(requests)).toEqual([
      ['price', 10],
      ['quantity', 2],
      ['total', 20],
    ]);
  });

  it('reports a selector again after an atom it reads changed, with the value its component rendered', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const write = renderRoot([totalSelector], { selectors: true });
    await untilLookedAt();
    write(({ set }) => set(priceAtom, 12));
    await untilLookedAt();

    expect(write.container.textContent).toBe('24');
    expect(sentValues(requests).slice(3)).toEqual([
      ['price', 12],
      ['total', 24],
    ]);
  });

  it('reports a selector that reads another selector', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const write = renderRoot([totalLabelSelector], { selectors: true });
    await untilLookedAt();
    write(({ set }) => set(quantityAtom, 3));
    await untilLookedAt();

    expect(reportedState(requests)).toEqual({
      price: 10,
      quantity: 3,
      total: 30,
      totalLabel: '$30',
    });
  });

  it('reports a selector only when its value changed', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const write = renderRoot([isLargeOrderSelector], { selectors: true });
    await untilLookedAt();
    write(({ set }) => set(priceAtom, 12));
    await untilLookedAt();

    expect(eventTypes(requests).filter((type) => type === 'recoil/isLargeOrder')).toHaveLength(1);
  });

  it('never shows a selector that nothing reads', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const write = renderRoot([priceAtom, totalSelector], { selectors: true });
    await untilLookedAt();
    write(({ set }) => set(priceAtom, 11));
    await untilLookedAt();

    expect(eventTypes(requests)).not.toContain(`recoil/${neverReadSelector.key}`);
  });

  it('ends the label of a selector once nothing reads it and what it read changed', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let writeToRoot: WriteToRoot = () => {};
    const app = (withTotal: boolean) => (
      <RecoilRoot>
        <ReportRecoilState selectors />
        <Reads nodes={withTotal ? [totalSelector] : [quantityAtom]} />
        <Writer onWrite={(write) => (writeToRoot = write)} />
      </RecoilRoot>
    );
    const { rerender } = render(app(true));
    await untilLookedAt();
    rerender(app(false));
    act(() => writeToRoot(({ set }) => set(priceAtom, 5)));
    await untilLookedAt();

    const events = sentValues(requests);
    expect(events[events.length - 1]).toEqual(['total', ENDED]);
    expect(events.filter(([label]) => label === 'total')).toEqual([
      ['total', 20],
      ['total', ENDED],
    ]);
    expect(reportedState(requests)).toEqual({ price: 5, quantity: 2 });
  });

  it('ends the labels of a selector, and of those that read it, once nothing reads any of them', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let writeToRoot: WriteToRoot = () => {};
    const app = (withLabel: boolean) => (
      <RecoilRoot>
        <ReportRecoilState selectors />
        <Reads nodes={withLabel ? [totalLabelSelector] : [quantityAtom]} />
        <Writer onWrite={(write) => (writeToRoot = write)} />
      </RecoilRoot>
    );
    const { rerender } = render(app(true));
    await untilLookedAt();
    rerender(app(false));
    act(() => writeToRoot(({ set }) => set(priceAtom, 6)));
    await untilLookedAt();

    expect(reportedState(requests)).toEqual({ price: 6, quantity: 2 });
    expect(sentValues(requests).filter(([, value]) => value === ENDED)).toEqual([
      ['total', ENDED],
      ['totalLabel', ENDED],
    ]);
  });

  it('reports afresh a selector whose label it ended once a component reads it again', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let writeToRoot: WriteToRoot = () => {};
    const app = (withTotal: boolean) => (
      <RecoilRoot>
        <ReportRecoilState selectors />
        <Reads nodes={withTotal ? [totalSelector] : [quantityAtom]} />
        <Writer onWrite={(write) => (writeToRoot = write)} />
      </RecoilRoot>
    );
    const { rerender } = render(app(true));
    await untilLookedAt();
    rerender(app(false));
    act(() => writeToRoot(({ set }) => set(priceAtom, 5)));
    await untilLookedAt();
    rerender(app(true));
    act(() => writeToRoot(({ set }) => set(quantityAtom, 4)));
    await untilLookedAt();

    expect(sentValues(requests).filter(([label]) => label === 'total')).toEqual([
      ['total', 20],
      ['total', ENDED],
      ['total', 20],
    ]);
  });

  it('reports a selector that failed with its error', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const failingSelector = selector<number>({
      key: 'failing',
      get: ({ get }) => {
        if (get(priceAtom) < 0) {
          throw new Error('negative price');
        }
        return get(priceAtom);
      },
    });
    let writeToRoot: WriteToRoot = () => {};
    const write = render(
      <RecoilRoot>
        <ReportRecoilState selectors />
        <ReadsLoadable node={failingSelector} />
        <Writer onWrite={(writeTo) => (writeToRoot = writeTo)} />
      </RecoilRoot>,
    );
    await untilLookedAt();
    act(() => writeToRoot(({ set }) => set(priceAtom, -1)));
    await untilLookedAt();

    expect(write.container.textContent).toBe('hasError');
    expect(sentValues(requests).filter(([label]) => label === 'failing')).toEqual([
      ['failing', 10],
      ['failing', { __type: 'Error', value: 'Error: negative price' }],
    ]);
  });

  it('reports a selector that is loading as a promise, then with its value as it settles', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const answer = deferred<string>();
    const greetingSelector = selector({ key: 'greetingSelector', get: () => answer.promise });
    const { container } = render(
      <RecoilRoot>
        <ReportRecoilState selectors />
        <ReadsLoadable node={greetingSelector} />
      </RecoilRoot>,
    );
    await untilLookedAt();
    expect(container.textContent).toBe('loading');
    const whileLoading = loadingIsKnown ? [['greetingSelector', loading]] : [];
    expect(sentValues(requests)).toEqual(whileLoading);

    await reactOn18.React.act(async () => answer.resolve('hello'));
    await vi.waitFor(() =>
      expect(sentValues(requests)).toEqual([...whileLoading, ['greetingSelector', 'hello']]),
    );
    expect(container.textContent).toBe('"hello"');
  });

  it('reports a selector that loads again after what it reads changed', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const answers = new Map([1, 2].map((userId) => [userId, deferred<string>()]));
    const userIdAtom = atom({ key: 'userId', default: 1 });
    const userNameSelector = selector({
      key: 'userName',
      get: ({ get }) => answers.get(get(userIdAtom))?.promise,
    });
    let writeToRoot: WriteToRoot = () => {};
    render(
      <RecoilRoot>
        <ReportRecoilState selectors />
        <ReadsLoadable node={userNameSelector} />
        <Writer onWrite={(write) => (writeToRoot = write)} />
      </RecoilRoot>,
    );
    await reactOn18.React.act(async () => answers.get(1)?.resolve('Ada'));
    await untilLookedAt();
    act(() => writeToRoot(({ set }) => set(userIdAtom, 2)));
    await untilLookedAt();
    await reactOn18.React.act(async () => answers.get(2)?.resolve('Grace'));

    await vi.waitFor(() =>
      expect(sentValues(requests).filter(([label]) => label === 'userName')).toEqual(
        loadingIsKnown
          ? [
              ['userName', loading],
              ['userName', 'Ada'],
              ['userName', loading],
              ['userName', 'Grace'],
            ]
          : [
              ['userName', 'Ada'],
              ['userName', ENDED],
              ['userName', 'Grace'],
            ],
      ),
    );
  });

  it('reports a selector that is loading and read only through another selector', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const answer = deferred<number>();
    const stockSelector = selector({ key: 'stock', get: () => answer.promise });
    const inStockSelector = selector({ key: 'inStock', get: ({ get }) => get(stockSelector) > 0 });
    render(
      <RecoilRoot>
        <ReportRecoilState selectors />
        <ReadsLoadable node={inStockSelector} />
      </RecoilRoot>,
    );
    await untilLookedAt();
    await reactOn18.React.act(async () => answer.resolve(3));

    await vi.waitFor(() => expect(reportedState(requests)).toEqual({ stock: 3, inStock: true }));
    expect(
      new Set(
        sentValues(requests)
          .slice(0, 2)
          .map((event) => JSON.stringify(event)),
      ),
    ).toEqual(
      new Set(
        (loadingIsKnown
          ? [
              ['inStock', loading],
              ['stock', loading],
            ]
          : [
              ['stock', 3],
              ['inStock', true],
            ]
        ).map((event) => JSON.stringify(event)),
      ),
    );
  });

  it('reports a selector whose component suspends on its first render once it settles', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const answer = deferred<string>();
    const profileSelector = selector({ key: 'profile', get: () => answer.promise });
    function Profile() {
      return <>{useRecoilValue(profileSelector)}</>;
    }
    const { container } = render(
      <RecoilRoot>
        <ReportRecoilState selectors />
        <React.Suspense fallback="waiting">
          <Profile />
        </React.Suspense>
      </RecoilRoot>,
    );
    await untilLookedAt();
    expect(container.textContent).toBe('waiting');
    // (Before Recoil 0.2.0 Recoil keeps a selector that is loading; from 0.2.0 it keeps
    // nothing, and a component that never rendered has not subscribed to it)
    const whileLoading = isRecoilAtLeast('0.2.0') ? [] : [['profile', { __type: 'Promise' }]];
    expect(sentValues(requests)).toEqual(whileLoading);

    await reactOn18.React.act(async () => answer.resolve('Ada'));

    await vi.waitFor(() =>
      expect(sentValues(requests)).toEqual([...whileLoading, ['profile', 'Ada']]),
    );
    expect(container.textContent).toBe('Ada');
  });

  it('runs no selector of its own: each runs as often as with no reporter', async () => {
    captureRequests();
    rocketStateMcp.enable();
    function countRuns(withReporter: boolean) {
      const runs = { total: 0, label: 0, unread: 0 };
      const name = withReporter ? 'reported' : 'alone';
      const ownAtom = atom({ key: `${name}Count`, default: 1 });
      const ownTotal = selector({
        key: `${name}Total`,
        get: ({ get }) => {
          runs.total += 1;
          return get(ownAtom) * 2;
        },
      });
      const ownLabel = selector({
        key: `${name}Label`,
        get: ({ get }) => {
          runs.label += 1;
          return `${get(ownTotal)}!`;
        },
      });
      selector({
        key: `${name}Unread`,
        get: ({ get }) => {
          runs.unread += 1;
          return get(ownAtom);
        },
      });
      const write = renderRoot([ownLabel], { selectors: withReporter });
      return { runs, write, ownAtom };
    }
    const alone = countRuns(false);
    const reported = countRuns(true);
    for (const { write, ownAtom } of [alone, reported]) {
      write(({ set }) => set(ownAtom, 2));
      write(({ set }) => set(ownAtom, 3));
    }
    await untilLookedAt();

    expect(reported.runs).toEqual(alone.runs);
    expect(reported.runs.unread).toBe(0);
  });

  it('reports a selector whose atom was set in a transition', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let setPrice: (price: number) => void = () => {};
    function PriceInput() {
      setPrice = useSetRecoilState(priceAtom);
      return null;
    }
    const { container } = render(
      <RecoilRoot>
        <ReportRecoilState selectors />
        <Reads nodes={[totalSelector]} />
        <PriceInput />
      </RecoilRoot>,
    );
    await untilLookedAt();
    act(() => reactOn18.React.startTransition(() => setPrice(7)));
    await untilLookedAt();

    expect(container.textContent).toBe('14');
    expect(reportedState(requests)).toEqual({ price: 7, quantity: 2, total: 14 });
  });

  it('reports the selectors of a transaction that an effect set off in the same render', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const discountAtom = atom({ key: 'discount', default: 0 });
    const toPaySelector = selector({
      key: 'toPay',
      get: ({ get }) => get(totalSelector) - get(discountAtom),
    });
    function DiscountLargeOrders() {
      const total = useRecoilValue(totalSelector);
      const setDiscount = useSetRecoilState(discountAtom);
      React.useEffect(() => setDiscount(total > 25 ? 5 : 0), [total, setDiscount]);
      return null;
    }
    let writeToRoot: WriteToRoot = () => {};
    const write = render(
      <RecoilRoot>
        <ReportRecoilState selectors />
        <Reads nodes={[toPaySelector]} />
        <DiscountLargeOrders />
        <Writer onWrite={(writeTo) => (writeToRoot = writeTo)} />
      </RecoilRoot>,
    );
    await untilLookedAt();
    act(() => writeToRoot(({ set }) => set(quantityAtom, 3)));
    await untilLookedAt();

    expect(write.container.textContent).toBe('25');
    expect(reportedState(requests)).toMatchObject({ total: 30, toPay: 25 });
    expect(sentValues(requests).filter(([label]) => label === 'toPay')).toEqual([
      ['toPay', 20],
      ['toPay', 25],
    ]);
  });

  // (Recoil 0.2.0 to 0.5.2 stop updating under React 18's StrictMode, with no reporter too)
  const recoilStopsUnderStrictMode = isRecoilAtLeast('0.2.0') && !isRecoilAtLeast('0.6.0');
  it.skipIf(recoilStopsUnderStrictMode)(
    'reports each change of a selector once under StrictMode',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let writeToRoot: WriteToRoot = () => {};
      render(
        <React.StrictMode>
          <RecoilRoot>
            <ReportRecoilState selectors />
            <Reads nodes={[totalSelector]} />
            <Writer onWrite={(write) => (writeToRoot = write)} />
          </RecoilRoot>
        </React.StrictMode>,
      );
      await untilLookedAt();
      act(() => writeToRoot(({ set }) => set(priceAtom, 3)));
      await untilLookedAt();

      expect(sentValues(requests).filter(([label]) => label === 'total')).toEqual([
        ['total', 20],
        ['total', 6],
      ]);
    },
  );

  // (`useRecoilRefresher_UNSTABLE` arrived in Recoil 0.5.0)
  it.skipIf(!isRecoilAtLeast('0.5.0'))('reports a selector that was refreshed', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let fetches = 0;
    const freshSelector = selector({ key: 'fresh', get: () => (fetches += 1) });
    let refresh = () => {};
    function Refresh() {
      refresh = reactOn18.Recoil.useRecoilRefresher_UNSTABLE(freshSelector);
      return null;
    }
    render(
      <RecoilRoot>
        <ReportRecoilState selectors />
        <Reads nodes={[freshSelector]} />
        <Refresh />
      </RecoilRoot>,
    );
    await untilLookedAt();
    act(() => refresh());
    await untilLookedAt();

    expect(sentValues(requests)).toEqual([
      ['fresh', 1],
      ['fresh', 2],
    ]);
  });

  it("leaves out Recoil's own selectors", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const startAtom = atom({ key: 'start', default: totalSelector });
    const write = renderRoot([startAtom, waitForAll([priceAtom, quantityAtom])], {
      selectors: true,
    });
    await untilLookedAt();
    write(({ set }) => set(priceAtom, 4));
    await untilLookedAt();

    expect(new Set(eventTypes(requests))).toEqual(
      new Set(['recoil/price', 'recoil/quantity', 'recoil/total']),
    );
  });

  it('tells `identify` it names a selector, and the family and parameter of a member', async () => {
    captureRequests();
    rocketStateMcp.enable();
    const lineSelector = selectorFamily({
      key: 'line',
      get:
        (line: { sku: string }) =>
        ({ get }) =>
          `${line.sku} x${get(quantityAtom)}`,
    });
    const identify = vi.fn((key: string) => key);
    renderRoot([lineSelector({ sku: 'A1' })], { selectors: true, identify });
    await untilLookedAt();

    expect(identify.mock.calls).toContainEqual([
      expect.stringMatching(/^line__selectorFamily\/\{"sku":"A1"\}\/\d+$/),
      { type: 'selector', family: { key: 'line', parameter: { sku: 'A1' } } },
    ]);
  });

  it('tells a session that starts later what each selector holds then', async () => {
    const requests = captureRequests();
    const write = renderRoot([totalSelector], { selectors: true });
    await untilLookedAt();
    write(({ set }) => set(quantityAtom, 5));
    await untilLookedAt();
    rocketStateMcp.enable();
    await untilSent();

    expect(reportedState(requests)).toEqual({
      price: 10,
      quantity: 5,
      total: 50,
    });
  });

  it('stops looking at the selectors when it unmounts', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let writeToRoot: WriteToRoot = () => {};
    const app = (withReporter: boolean) => (
      <RecoilRoot>
        {withReporter && <ReportRecoilState selectors />}
        <Reads nodes={[totalSelector]} />
        <Writer onWrite={(write) => (writeToRoot = write)} />
      </RecoilRoot>
    );
    const { rerender } = render(app(true));
    act(() => writeToRoot(({ set }) => set(priceAtom, 2)));
    rerender(app(false));
    await untilLookedAt();

    expect(eventTypes(requests)).not.toContain('recoil/total');
  });
});

describe('a Recoil app reporting its selectors to the MCP server', () => {
  it('lets a client see a selector change, and leave the state when nothing reads it', async () => {
    const server = await startMcpServerUnderTest();
    try {
      rocketStateMcp.enable({ name: 'Shop', port: server.port });
      let writeToRoot: WriteToRoot = () => {};
      const app = (withTotal: boolean) => (
        <RecoilRoot>
          <ReportRecoilState selectors />
          <Reads nodes={withTotal ? [totalSelector] : [quantityAtom]} />
          <Writer onWrite={(write) => (writeToRoot = write)} />
        </RecoilRoot>
      );
      const { rerender } = render(app(true));
      await server.callTool('wait_for_event', { since: '0-0', match: 'recoil/total' });
      const { cursor } = await server.callTool('get_state');

      act(() => writeToRoot(({ set }) => set(quantityAtom, 3)));
      await server.callTool('wait_for_event', { since: cursor, match: 'recoil/total' });
      const listed = await server.callTool('list_events', { since: cursor, match: 'recoil/total' });
      const events = listed.events as Array<Record<string, unknown>>;
      const detail = await server.callTool('get_event', { id: events[0].id });
      expect(detail.changes).toEqual([{ path: 'total', before: 20, after: 30 }]);
      expect((await server.callTool('get_state')).state).toEqual({
        price: 10,
        quantity: 3,
        total: 30,
      });

      const { cursor: cursorBefore } = await server.callTool('get_state');
      rerender(app(false));
      act(() => writeToRoot(({ set }) => set(priceAtom, 1)));
      await server.callTool('wait_for_event', { since: cursorBefore, match: 'recoil/total' });
      // (The label ended: the server shows the selector no more)
      expect((await server.callTool('get_state')).state).toEqual({ price: 1, quantity: 3 });
    } finally {
      rocketStateMcp.disable();
      await server.stop();
    }
  });

  it.skipIf(!loadingIsKnown)(
    'lets a client see a selector that is loading, then its value',
    async () => {
      const server = await startMcpServerUnderTest();
      try {
        rocketStateMcp.enable({ name: 'Shop', port: server.port });
        const answer = deferred<string[]>();
        const ordersSelector = selector({ key: 'orders', get: () => answer.promise });
        render(
          <RecoilRoot>
            <ReportRecoilState selectors />
            <ReadsLoadable node={ordersSelector} />
          </RecoilRoot>,
        );
        await server.callTool('wait_for_event', { since: '0-0', match: 'recoil/orders' });
        expect((await server.callTool('get_state')).state).toEqual({
          orders: { __type: 'Promise' },
        });
        const { cursor } = await server.callTool('get_state');

        await reactOn18.React.act(async () => answer.resolve(['A1']));
        await server.callTool('wait_for_event', { since: cursor, match: 'recoil/orders' });
        expect((await server.callTool('get_state')).state).toEqual({ orders: ['A1'] });
      } finally {
        rocketStateMcp.disable();
        await server.stop();
      }
    },
  );
});
