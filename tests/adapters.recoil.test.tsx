'use no memo';
// (The React Compiler run leaves this file as written: what it compiles imports
// `react/compiler-runtime`, which would be React 19's, and Recoil runs on React 18 here)

import { describe, it, expect, expectTypeOf, vi, afterEach } from 'vitest';
import * as React from 'react';
import {
  atom,
  atomFamily,
  selector,
  RecoilRoot,
  useRecoilTransaction_UNSTABLE,
  useRecoilValueLoadable,
  useSetRecoilState,
} from 'recoil';
import { reportStore, rocketStateMcp } from '../src/adapters';
import {
  ReportRecoilState,
  useReportRecoilState,
  type RecoilNodeDescription,
  type ReportRecoilStateOptions,
  type ReportRecoilStateProps,
} from '../src/adapters/recoil';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import { startMcpServerUnderTest } from './helpers/mcpServer';
import {
  createRecoilHarness,
  ENDED,
  Reads,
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
  vi.restoreAllMocks();
});

// Recoil's atoms are known by their keys in the whole program, so each is made once
const countAtom = atom({ key: 'count', default: 0 });
const nameAtom = atom({ key: 'name', default: 'Ada' });
const cartAtom = atom({ key: 'cart', default: { items: [{ id: 1, qty: 2 }], total: 12 } });
const tagsAtom = atom({ key: 'tags', default: new Set(['new']) });
const unreadAtom = atom({ key: 'unread', default: 3 });
const todoFamily = atomFamily({ key: 'todo', default: (id: number) => ({ id, done: false }) });
const doubledSelector = selector({ key: 'doubled', get: ({ get }) => get(countAtom) * 2 });

describe('the React these tests run on', () => {
  it('is React 18 for Recoil and the adapter, whatever React is installed', () => {
    // (In brackets: the build's list of names it shortens has `version` on it)
    expect(React['version']).toMatch(/^18\./);
  });
});

describe('<ReportRecoilState />', () => {
  it('reports every atom that has a value as it mounts, each under its key', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    renderRoot([countAtom, nameAtom, cartAtom, tagsAtom]);
    await untilSent();

    expect(eventTypes(requests)).toEqual([
      'recoil/count',
      'recoil/name',
      'recoil/cart',
      'recoil/tags',
    ]);
    expect(requests[requests.length - 1].batch.state).toEqual({
      count: 0,
      name: 'Ada',
      cart: { items: [{ id: 1, qty: 2 }], total: 12 },
      tags: { __type: 'Set', value: ['new'] },
    });
  });

  it('reports each atom a transaction modified, once per change', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const write = renderRoot([countAtom, nameAtom]);
    write(({ set }) => set(countAtom, 1));
    write(({ set }) => set(countAtom, (count) => count + 1));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      ['count', 0],
      ['name', 'Ada'],
      ['count', 1],
      ['count', 2],
    ]);
  });

  // (`useRecoilTransaction_UNSTABLE` arrived in Recoil 0.4.0)
  const hasTransactions = 'useRecoilTransaction_UNSTABLE' in reactOn18.Recoil;
  it.skipIf(!hasTransactions)(
    'reports one change per atom of a transaction that sets two',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let setBoth = () => {};
      function Both() {
        setBoth = useRecoilTransaction_UNSTABLE(({ set }) => () => {
          set(countAtom, 5);
          set(nameAtom, 'Grace');
        });
        return null;
      }
      render(
        <RecoilRoot>
          <ReportRecoilState />
          <Reads nodes={[countAtom, nameAtom]} />
          <Both />
        </RecoilRoot>,
      );
      act(() => setBoth());
      await untilSent();

      expect(sentValues(requests).slice(2)).toEqual([
        ['count', 5],
        ['name', 'Grace'],
      ]);
    },
  );

  it('reports the default of an atom that was reset', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const write = renderRoot([countAtom]);
    write(({ set }) => set(countAtom, 9));
    write(({ reset }) => reset(countAtom));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      ['count', 0],
      ['count', 9],
      ['count', 0],
    ]);
  });

  it('reports the atoms of an atom family under their keys', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const write = renderRoot([todoFamily(1)]);
    write(({ set }) => set(todoFamily(2), { id: 2, done: true }));
    await untilSent();

    // (Before Recoil 0.3.0 a family's default made by a function is a selector of Recoil's:
    // `todo__1` then holds `DefaultValue` until it is set, as an atom whose default is a
    // selector does, and is reported once it is set)
    const familyDefaultIsASelector = !isRecoilAtLeast('0.3.0');
    expect(sentValues(requests)).toEqual([
      ...(familyDefaultIsASelector ? [] : [['todo__1', { id: 1, done: false }]]),
      ['todo__2', { id: 2, done: true }],
    ]);
  });

  it('reports an atom first set after it mounted, at that change', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const write = renderRoot([]);
    write(({ set }) => set(unreadAtom, 4));
    await untilSent();

    expect(sentValues(requests)).toEqual([['unread', 4]]);
  });

  it('leaves selectors out, and reports the atoms they read', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const write = renderRoot([doubledSelector]);
    write(({ set }) => set(countAtom, 4));
    await untilSent();

    expect(eventTypes(requests)).toEqual(['recoil/count', 'recoil/count']);
    expect(requests[requests.length - 1].batch.state).toEqual({ count: 4 });
  });

  it('runs no selector, and so starts no request, of its own', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const fetchUser = vi.fn(async () => ({ name: 'Ada' }));
    const userSelector = selector({ key: 'user', get: () => fetchUser() });
    function ReadsLoadable() {
      useRecoilValueLoadable(userSelector);
      return null;
    }
    let writeToRoot: WriteToRoot = () => {};
    render(
      <RecoilRoot>
        <ReportRecoilState />
        <ReadsLoadable />
        <Reads nodes={[countAtom]} />
        <Writer onWrite={(write) => (writeToRoot = write)} />
      </RecoilRoot>,
    );
    act(() => writeToRoot(({ set }) => set(countAtom, 1)));
    await untilSent();

    expect(fetchUser).toHaveBeenCalledTimes(1);
    expect(eventTypes(requests)).toEqual(['recoil/count', 'recoil/count']);
  });

  it('reports an atom that is loading as a promise, then with its value as it settles', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let deliver: (value: string) => void = () => {};
    const greetingAtom = atom({
      key: 'greeting',
      default: new Promise<string>((resolve) => (deliver = resolve)),
    });
    function ReadsLoadable() {
      useRecoilValueLoadable(greetingAtom);
      return null;
    }
    render(
      <RecoilRoot>
        <ReportRecoilState />
        <ReadsLoadable />
      </RecoilRoot>,
    );
    await untilSent();
    expect(sentValues(requests)).toEqual([['greeting', { __type: 'Promise' }]]);

    deliver('hello');

    // (Recoil writes the value when the promise settles, and React renders it later)
    await vi.waitFor(() =>
      expect(sentValues(requests)).toEqual([
        ['greeting', { __type: 'Promise' }],
        ['greeting', 'hello'],
      ]),
    );
  });

  it('tells a session that starts later of an atom that is still loading', async () => {
    const requests = captureRequests();
    const pendingAtom = atom({ key: 'pending', default: new Promise<string>(() => {}) });
    function ReadsLoadable() {
      useRecoilValueLoadable(pendingAtom);
      return null;
    }
    render(
      <RecoilRoot>
        <ReportRecoilState />
        <ReadsLoadable />
      </RecoilRoot>,
    );
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[requests.length - 1].batch.state).toEqual({
      pending: { __type: 'Promise' },
    });
  });

  // (An atom whose default is a loadable takes the loadable's state from Recoil 0.7.0:
  // before, it holds the loadable itself as its value)
  it.skipIf(!isRecoilAtLeast('0.7.0'))('reports an atom that failed with its error', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const failedAtom = atom({
      key: 'failed',
      default: reactOn18.Recoil.RecoilLoadable.error(new Error('offline')),
    });
    function ReadsLoadable() {
      useRecoilValueLoadable(failedAtom);
      return null;
    }
    render(
      <RecoilRoot>
        <ReportRecoilState />
        <ReadsLoadable />
      </RecoilRoot>,
    );
    await untilSent();

    expect(sentValues(requests)).toEqual([
      ['failed', { __type: 'Error', value: 'Error: offline' }],
    ]);
  });

  // (Before Recoil 0.7.0 an atom fails through a default promise that rejects. From 0.5.0
  // Recoil itself then leaves a rejection unhandled, with no reporter rendered too, which
  // fails the run; from 0.7.0 the test above fails an atom with no promise)
  it.skipIf(isRecoilAtLeast('0.5.0'))(
    'reports an atom whose default promise rejected as a promise, then with its error',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let fail: (error: Error) => void = () => {};
      const failedAtom = atom<string>({
        key: 'rejected',
        default: new Promise<string>((_resolve, reject) => (fail = reject)),
      });
      function ReadsLoadable() {
        useRecoilValueLoadable(failedAtom);
        return null;
      }
      render(
        <RecoilRoot>
          <ReportRecoilState />
          <ReadsLoadable />
        </RecoilRoot>,
      );
      await untilSent();
      expect(sentValues(requests)).toEqual([['rejected', { __type: 'Promise' }]]);

      fail(new Error('offline'));

      await vi.waitFor(() =>
        expect(sentValues(requests)).toEqual([
          ['rejected', { __type: 'Promise' }],
          ['rejected', { __type: 'Error', value: 'Error: offline' }],
        ]),
      );
    },
  );

  it('reports an atom whose default is a selector once it is set', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const startAtom = atom({ key: 'start', default: doubledSelector });
    const write = renderRoot([startAtom]);
    write(({ set }) => set(startAtom, 7));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      ['count', 0],
      ['start', 7],
    ]);
  });

  it('reports each atom under the label `identify` gives it, and leaves out what it refuses', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const identify = vi.fn((key: string) => (key === 'name' ? undefined : `Shop ${key}`));
    const write = renderRoot([countAtom, nameAtom], { identify });
    write(({ set }) => set(nameAtom, 'Grace'));
    write(({ set }) => set(countAtom, 1));
    await untilSent();

    expect(eventTypes(requests)).toEqual(['recoil/Shop count', 'recoil/Shop count']);
    expect(identify).toHaveBeenCalledTimes(2);
  });

  it('keeps two roots apart, each reporting its own changes', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const writeLeft = renderRoot([countAtom], { identify: (key) => `Left ${key}` });
    renderRoot([countAtom], { identify: (key) => `Right ${key}` });
    writeLeft(({ set }) => set(countAtom, 1));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      ['Left count', 0],
      ['Right count', 0],
      ['Left count', 1],
    ]);
  });

  it('reports the atoms of a second root as `key#2` when no `identify` tells the roots apart', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const writeLeft = renderRoot([countAtom]);
    const writeRight = renderRoot([countAtom]);
    writeLeft(({ set }) => set(countAtom, 1));
    writeRight(({ set }) => set(countAtom, 2));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      ['count', 0],
      ['count#2', 0],
      ['count', 1],
      ['count#2', 2],
    ]);
  });

  it('gives the label of a root whose reporter unmounted to the next root that reports the key', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const left = render(
      <RecoilRoot>
        <ReportRecoilState />
        <Reads nodes={[countAtom]} />
      </RecoilRoot>,
    );
    renderRoot([countAtom]);
    left.rerender(
      <RecoilRoot>
        <Reads nodes={[countAtom]} />
      </RecoilRoot>,
    );
    await untilSent();
    renderRoot([countAtom]);
    await untilSent();

    expect(sentValues(requests)).toEqual([
      ['count', 0],
      ['count#2', 0],
      ['count', ENDED],
      ['count', 0],
    ]);
  });

  it('ends the labels of a reporter that unmounted as another mounted in its place in the same commit, which takes them', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const app = (reporterKey: string) => (
      <RecoilRoot>
        <ReportRecoilState key={reporterKey} />
        <Reads nodes={[countAtom]} />
      </RecoilRoot>
    );
    const { rerender } = render(app('first'));
    rerender(app('second'));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      ['count', 0],
      ['count', ENDED],
      ['count', 0],
    ]);
  });

  it('lets a store of another library reported under the label of an atom take it, and takes it back as the atom changes, the end of the store then telling the server nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    let writeToRoot: WriteToRoot = () => {};
    const app = (withReporter: boolean) => (
      <RecoilRoot>
        {withReporter && <ReportRecoilState />}
        <Reads nodes={[countAtom]} />
        <Writer onWrite={(write) => (writeToRoot = write)} />
      </RecoilRoot>
    );
    const { rerender } = render(app(true));
    const stopStore = reportStore(
      () => () => {},
      () => 'from the store',
      { identify: 'count' },
    );
    act(() => writeToRoot(({ set }) => set(countAtom, 1)));
    stopStore();
    rerender(app(false));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      ['count', 0],
      ['count', 'from the store'],
      ['count', 1],
      ['count', ENDED],
    ]);
    expect(eventTypes(requests)).toEqual([
      'recoil/count',
      'store/count',
      'recoil/count',
      'recoil/count',
    ]);
  });

  it('ends every label it reported when it unmounts, and reports no more', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let writeToRoot: WriteToRoot = () => {};
    const app = (withReporter: boolean) => (
      <RecoilRoot>
        {withReporter && <ReportRecoilState />}
        <Reads nodes={[countAtom]} />
        <Writer onWrite={(write) => (writeToRoot = write)} />
      </RecoilRoot>
    );
    const { rerender } = render(app(true));
    rerender(app(false));
    act(() => writeToRoot(({ set }) => set(countAtom, 1)));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      ['count', 0],
      ['count', ENDED],
    ]);
  });

  it('reports to a session that starts after it mounted what every atom holds then', async () => {
    const requests = captureRequests();
    const write = renderRoot([countAtom, nameAtom]);
    write(({ set }) => set(countAtom, 3));
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[requests.length - 1].batch.state).toEqual({ count: 3, name: 'Ada' });
  });

  it('reports to a session that starts later an atom first set while no session was on', async () => {
    const requests = captureRequests();
    const write = renderRoot([countAtom]);
    write(({ set }) => set(unreadAtom, 6));
    write(({ set }) => set(unreadAtom, 7));
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[requests.length - 1].batch.state).toEqual({ count: 0, unread: 7 });
  });

  it('tells a session that starts later nothing of an atom `identify` left out', async () => {
    const requests = captureRequests();
    const write = renderRoot([countAtom, nameAtom], {
      identify: (key) => (key === 'name' ? undefined : key),
    });
    write(({ set }) => set(nameAtom, 'Grace'));
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[requests.length - 1].batch.state).toEqual({ count: 0 });
  });

  it('leaves Recoil working as before while no session is on', async () => {
    const requests = captureRequests();
    const { container } = render(
      <RecoilRoot>
        <ReportRecoilState />
        <Reads nodes={[countAtom]} />
        <Writer onWrite={(write) => write(({ set }) => set(countAtom, 8))} />
      </RecoilRoot>,
    );
    await untilSent();

    expect(container.textContent).toBe('8');
    expect(requests).toHaveLength(0);
  });

  // (Recoil 0.2.0 to 0.5.2 stop updating under React 18's StrictMode, with no reporter too:
  // a set leaves the screen and every transaction observer as they were)
  const recoilStopsUnderStrictMode = isRecoilAtLeast('0.2.0') && !isRecoilAtLeast('0.6.0');
  it.skipIf(recoilStopsUnderStrictMode)(
    'reports each change once under StrictMode, which mounts it twice',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      let writeToRoot: WriteToRoot = () => {};
      render(
        <React.StrictMode>
          <RecoilRoot>
            <ReportRecoilState />
            <Reads nodes={[countAtom]} />
            <Writer onWrite={(write) => (writeToRoot = write)} />
          </RecoilRoot>
        </React.StrictMode>,
      );
      act(() => writeToRoot(({ set }) => set(countAtom, 1)));
      await untilSent();

      // (No ending and no second first report for the unmount and mount StrictMode makes)
      expect(sentValues(requests)).toEqual([
        ['count', 0],
        ['count', 1],
      ]);
    },
  );

  it.skipIf(recoilStopsUnderStrictMode)(
    'ends its labels once when it unmounts under StrictMode',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const app = (withReporter: boolean) => (
        <React.StrictMode>
          <RecoilRoot>
            {withReporter && <ReportRecoilState />}
            <Reads nodes={[countAtom, nameAtom]} />
          </RecoilRoot>
        </React.StrictMode>
      );
      const { rerender } = render(app(true));
      await untilSent();
      rerender(app(false));
      await untilSent();

      expect(sentValues(requests)).toEqual([
        ['count', 0],
        ['name', 'Ada'],
        ['count', ENDED],
        ['name', ENDED],
      ]);
    },
  );

  it("leaves Recoil's own error for a reporter outside a <RecoilRoot> as it is", () => {
    // (React logs the error, and React 18 throws it again in a window event: both kept quiet)
    const originalConsoleError = console.error;
    const cancelErrorEvent = (event: Event) => event.preventDefault();
    console.error = () => {};
    window.addEventListener('error', cancelErrorEvent);
    try {
      expect(() => render(<ReportRecoilState />)).toThrow(/RecoilRoot/);
    } finally {
      window.removeEventListener('error', cancelErrorEvent);
      console.error = originalConsoleError;
    }
  });

  it('works as a hook in a component of the app', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function App() {
      useReportRecoilState({ identify: (key) => `App ${key}` });
      return <Reads nodes={[nameAtom]} />;
    }
    render(
      <RecoilRoot>
        <App />
      </RecoilRoot>,
    );
    await untilSent();

    expect(sentValues(requests)).toEqual([['App name', 'Ada']]);
  });

  it('takes an `identify` that names or refuses a key, and nothing else', () => {
    expectTypeOf(useReportRecoilState)
      .parameter(0)
      .toEqualTypeOf<ReportRecoilStateOptions | undefined>();
    expectTypeOf<{ identify: (key: string) => string }>().toMatchTypeOf<ReportRecoilStateOptions>();
    expectTypeOf<{
      identify: (key: string, description: RecoilNodeDescription) => string | undefined;
    }>().toMatchTypeOf<ReportRecoilStateOptions>();
    expectTypeOf<{ identify: undefined }>().toMatchTypeOf<ReportRecoilStateOptions>();
    expectTypeOf<{ identify: string }>().not.toMatchTypeOf<ReportRecoilStateOptions>();
    expectTypeOf<{
      identify: (key: number) => string;
    }>().not.toMatchTypeOf<ReportRecoilStateOptions>();
  });

  it('takes `selectors` as a prop of the component, and not as an option of the hook', () => {
    expectTypeOf(ReportRecoilState).parameter(0).toEqualTypeOf<ReportRecoilStateProps>();
    expectTypeOf<{ selectors: true }>().toMatchTypeOf<ReportRecoilStateProps>();
    expectTypeOf<{ selectors: undefined }>().toMatchTypeOf<ReportRecoilStateProps>();
    expectTypeOf<ReportRecoilStateOptions>().not.toHaveProperty('selectors');
  });
});

describe('the atoms <ReportRecoilState /> finds, and how it names them', () => {
  it('reports an atom first read after it mounted at the next transaction', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const betaFlagAtom = atom({ key: 'betaFlag', default: false });
    let writeToRoot: WriteToRoot = () => {};
    const app = (withFlag: boolean) => (
      <RecoilRoot>
        <ReportRecoilState />
        <Reads nodes={withFlag ? [countAtom, betaFlagAtom] : [countAtom]} />
        <Writer onWrite={(write) => (writeToRoot = write)} />
      </RecoilRoot>
    );
    const { rerender } = render(app(false));
    rerender(app(true));
    await untilSent();
    // (Recoil tells nothing of a first read)
    expect(sentValues(requests)).toEqual([['count', 0]]);

    act(() => writeToRoot(({ set }) => set(countAtom, 1)));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      ['count', 0],
      ['count', 1],
      ['betaFlag', false],
    ]);
  });

  it('tells `identify` whether a key is an atom, and the family and parameter of a member', async () => {
    rocketStateMcp.enable();
    captureRequests();
    const cellFamily = atomFamily({ key: 'cell', default: 0 });
    const identify = vi.fn((key: string) => key);
    const write = renderRoot([countAtom], { identify });
    write(({ set }) => set(cellFamily({ row: 1, column: 2 }), 5));
    write(({ set }) => set(todoFamily(2), { id: 2, done: true }));
    await untilSent();

    expect(identify.mock.calls).toEqual([
      ['count', { type: 'atom', family: undefined }],
      [
        'cell__{"column":2,"row":1}',
        { type: 'atom', family: { key: 'cell', parameter: { column: 2, row: 1 } } },
      ],
      ['todo__2', { type: 'atom', family: { key: 'todo', parameter: 2 } }],
    ]);
  });

  it('labels the members of a family readably with the pattern of its documentation', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const write = renderRoot([countAtom], {
      identify: (key, { family }) =>
        family === undefined ? key : `${family.key} ${JSON.stringify(family.parameter)}`,
    });
    write(({ set }) => set(todoFamily(3), { id: 3, done: true }));
    await untilSent();

    expect(eventTypes(requests)).toEqual(['recoil/count', 'recoil/todo 3']);
  });

  it('leaves out a key `identify` throws for, and goes on with the others', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const write = renderRoot([countAtom, nameAtom], {
      identify: (key) => {
        if (key === 'name') {
          throw new Error('no label');
        }
        return key;
      },
    });
    write(({ set }) => set(nameAtom, 'Grace'));
    write(({ set }) => set(countAtom, 1));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      ['count', 0],
      ['count', 1],
    ]);
  });
});

describe('a Recoil app reporting to the MCP server', () => {
  it('lets a client see an atom a component set, and what the change did', async () => {
    const server = await startMcpServerUnderTest();
    try {
      rocketStateMcp.enable({ name: 'Shop', port: server.port });
      function AddToCart() {
        const setCart = useSetRecoilState(cartAtom);
        return (
          <button
            onClick={() =>
              setCart((cart) => ({ items: [...cart.items, { id: 7, qty: 1 }], total: 20 }))
            }
          >
            Add
          </button>
        );
      }
      const { container } = render(
        <RecoilRoot>
          <ReportRecoilState />
          <Reads nodes={[cartAtom]} />
          <AddToCart />
        </RecoilRoot>,
      );
      await server.callTool('wait_for_event', { since: '0-0', match: 'recoil/cart' });
      const { cursor } = await server.callTool('get_state');

      act(() => container.querySelector('button')?.click());
      await server.callTool('wait_for_event', { since: cursor, timeoutMs: 10_000 });
      const listed = await server.callTool('list_events', { since: cursor });
      const events = listed.events as Array<Record<string, unknown>>;
      expect(events.map((event) => event.type)).toEqual(['recoil/cart']);

      const detail = await server.callTool('get_event', { id: events[0].id });
      expect(detail.changes).toEqual([
        { path: 'cart.items[1]', after: { id: 7, qty: 1 } },
        { path: 'cart.total', before: 12, after: 20 },
      ]);
      expect((await server.callTool('get_state')).state).toEqual({
        cart: {
          items: [
            { id: 1, qty: 2 },
            { id: 7, qty: 1 },
          ],
          total: 20,
        },
      });
    } finally {
      rocketStateMcp.disable();
      await server.stop();
    }
  });
});
