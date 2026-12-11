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
  useRecoilCallback,
  useRecoilTransaction_UNSTABLE,
  useRecoilValue,
  useRecoilValueLoadable,
  useSetRecoilState,
  type RecoilValueReadOnly,
} from 'recoil';
import { rocketStateMcp } from '../src/adapters';
import {
  ReportRecoilState,
  useReportRecoilState,
  type ReportRecoilStateOptions,
} from '../src/adapters/recoil';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import { startMcpServerUnderTest } from './helpers/mcpServer';

/**
 * Recoil is archived and does not run on React 19, the React this repository installs
 * (and CI runs the suite with React 16.8, 17 and 18 installed as `react` too). So this
 * file runs Recoil, and the adapter, on React 18 whatever `react` is: `react-18` and
 * `react-dom-18` are installed beside it. Recoil and React DOM 18 are loaded by Node with
 * their `react` and `react-dom` redirected to those (through Node's module resolution,
 * `Module._resolveFilename`, put back as soon as they are loaded), and `vi.mock` hands
 * the same modules to the adapter and to this file.
 */
const reactOn18 = await vi.hoisted(async () => {
  const { default: Module, createRequire } = await import('node:module');
  const { dirname, sep } = await import('node:path');
  type ResolveFilename = (
    request: string,
    parent?: { filename?: string },
    ...rest: unknown[]
  ) => string;
  const nodeModules = Module as unknown as { _resolveFilename: ResolveFilename };
  const requireHere = createRequire(import.meta.url);
  const folderOf = (name: string) => dirname(requireHere.resolve(`${name}/package.json`)) + sep;
  const redirectedFolders = [folderOf('recoil'), folderOf('react-dom-18')];
  const resolveAsNodeDoes = nodeModules._resolveFilename;
  nodeModules._resolveFilename = function (request, parent, ...rest) {
    const isRedirected = redirectedFolders.some((folder) => parent?.filename?.startsWith(folder));
    const renamed = request.replace(/^(react-dom|react)(?=\/|$)/, '$1-18');
    if (isRedirected && renamed !== request) {
      return requireHere.resolve(renamed);
    }
    return resolveAsNodeDoes.call(this, request, parent, ...rest);
  };
  try {
    return {
      React: requireHere('react-18') as typeof import('react'),
      createRoot: (requireHere('react-dom-18/client') as typeof import('react-dom/client'))
        .createRoot,
      Recoil: requireHere('recoil') as typeof import('recoil'),
      // (In brackets: the build's list of names it shortens has `version` on it)
      recoilVersion: (requireHere('recoil/package.json') as Record<string, string>)['version'],
    };
  } finally {
    nodeModules._resolveFilename = resolveAsNodeDoes;
  }
});

vi.mock('react', () => ({ ...reactOn18.React, default: reactOn18.React }));
vi.mock('recoil', () => reactOn18.Recoil);

// Tells React 18 that updates are wrapped in `act()`, so it does not warn
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function act(work: () => void): void {
  reactOn18.React.act(work);
}

/** What every test mounted, unmounted in `afterEach`. */
const unmounts: Array<() => void> = [];

function render(element: React.ReactElement) {
  const container = document.createElement('div');
  const root = reactOn18.createRoot(container);
  act(() => root.render(element));
  const unmount = () => act(() => root.unmount());
  unmounts.push(unmount);
  return { container, rerender: (next: React.ReactElement) => act(() => root.render(next)) };
}

afterEach(() => {
  unmounts.splice(0).forEach((unmount) => unmount());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

// Recoil's atoms are known by their keys in the whole program, so each is made once
const countAtom = atom({ key: 'count', default: 0 });
const nameAtom = atom({ key: 'name', default: 'Ada' });
const cartAtom = atom({ key: 'cart', default: { items: [{ id: 1, qty: 2 }], total: 12 } });
const tagsAtom = atom({ key: 'tags', default: new Set(['new']) });
const unreadAtom = atom({ key: 'unread', default: 3 });
const todoFamily = atomFamily({ key: 'todo', default: (id: number) => ({ id, done: false }) });
const doubledSelector = selector({ key: 'doubled', get: ({ get }) => get(countAtom) * 2 });

/**
 * Whether the Recoil under test is `version` or a later release. The adapter works from
 * Recoil 0.0.11, and these tests run on every release from there: a few things that
 * Recoil itself does differently in older releases are asked here.
 */
function isRecoilAtLeast(version: string): boolean {
  const installedParts = reactOn18.recoilVersion.split('.').map(Number);
  const wantedParts = version.split('.').map(Number);
  const firstDifference = installedParts.findIndex((part, index) => part !== wantedParts[index]);
  return firstDifference === -1 || installedParts[firstDifference] > wantedParts[firstDifference];
}

function Read({ recoilValue }: { recoilValue: RecoilValueReadOnly<unknown> }) {
  return <>{JSON.stringify(useRecoilValue(recoilValue))}</>;
}

/** Reads atoms, as the components of an app do: Recoil knows of an atom once it is read. */
function Reads({ atoms }: { atoms: ReadonlyArray<RecoilValueReadOnly<unknown>> }) {
  return (
    <>
      {atoms.map((recoilValue) => (
        <Read key={recoilValue.key} recoilValue={recoilValue} />
      ))}
    </>
  );
}

type RecoilWrite = Parameters<Parameters<typeof useRecoilCallback>[0]>[0];
type WriteToRoot = (work: (tools: RecoilWrite) => void) => void;

/** Hands the test a function that writes to the root it is rendered in. */
function Writer({ onWrite }: { onWrite: (write: WriteToRoot) => void }) {
  const write = useRecoilCallback(
    (tools) => (work: (tools: RecoilWrite) => void) => work(tools),
    [],
  );
  React.useEffect(() => {
    onWrite(write);
  }, [onWrite, write]);
  return null;
}

/** A root with a reporter, a component reading `atoms`, and a way to write to it. */
function renderRoot(
  atoms: ReadonlyArray<RecoilValueReadOnly<unknown>>,
  options: ReportRecoilStateOptions = {},
) {
  let writeToRoot: WriteToRoot = () => {};
  render(
    <RecoilRoot>
      <ReportRecoilState {...options} />
      <Reads atoms={atoms} />
      <Writer onWrite={(write) => (writeToRoot = write)} />
    </RecoilRoot>,
  );
  return (work: (tools: RecoilWrite) => void) => act(() => writeToRoot(work));
}

function sentValues(requests: Parameters<typeof sentEvents>[0]) {
  return sentEvents(requests).map((event) => [event.identify, event.value]);
}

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
          <Reads atoms={[countAtom, nameAtom]} />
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
        <Reads atoms={[countAtom]} />
        <Writer onWrite={(write) => (writeToRoot = write)} />
      </RecoilRoot>,
    );
    act(() => writeToRoot(({ set }) => set(countAtom, 1)));
    await untilSent();

    expect(fetchUser).toHaveBeenCalledTimes(1);
    expect(eventTypes(requests)).toEqual(['recoil/count', 'recoil/count']);
  });

  it('reports an atom that is loading once it has a value', async () => {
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
    expect(sentEvents(requests)).toEqual([]);

    deliver('hello');

    // (Recoil writes the value when the promise settles, and React renders it later)
    await vi.waitFor(() => expect(sentValues(requests)).toEqual([['greeting', 'hello']]));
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
    'reports an atom whose default promise rejected with its error',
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
      expect(sentEvents(requests)).toEqual([]);

      fail(new Error('offline'));

      await vi.waitFor(() =>
        expect(sentValues(requests)).toEqual([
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

  it('reports two roots under the same labels when no `identify` tells them apart', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const writeLeft = renderRoot([countAtom]);
    const writeRight = renderRoot([countAtom]);
    writeLeft(({ set }) => set(countAtom, 1));
    writeRight(({ set }) => set(countAtom, 2));
    await untilSent();

    expect(sentValues(requests)).toEqual([
      ['count', 0],
      ['count', 0],
      ['count', 1],
      ['count', 2],
    ]);
  });

  it('stops reporting when it unmounts', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let writeToRoot: WriteToRoot = () => {};
    const app = (withReporter: boolean) => (
      <RecoilRoot>
        {withReporter && <ReportRecoilState />}
        <Reads atoms={[countAtom]} />
        <Writer onWrite={(write) => (writeToRoot = write)} />
      </RecoilRoot>
    );
    const { rerender } = render(app(true));
    rerender(app(false));
    act(() => writeToRoot(({ set }) => set(countAtom, 1)));
    await untilSent();

    expect(sentValues(requests)).toEqual([['count', 0]]);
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
        <Reads atoms={[countAtom]} />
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
            <Reads atoms={[countAtom]} />
            <Writer onWrite={(write) => (writeToRoot = write)} />
          </RecoilRoot>
        </React.StrictMode>,
      );
      act(() => writeToRoot(({ set }) => set(countAtom, 1)));
      await untilSent();

      expect(sentValues(requests)).toEqual([
        ['count', 0],
        ['count', 0],
        ['count', 1],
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
      return <Reads atoms={[nameAtom]} />;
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
    expectTypeOf(ReportRecoilState).parameter(0).toEqualTypeOf<ReportRecoilStateOptions>();
    expectTypeOf<{ identify: (key: string) => string }>().toMatchTypeOf<ReportRecoilStateOptions>();
    expectTypeOf<{ identify: undefined }>().toMatchTypeOf<ReportRecoilStateOptions>();
    expectTypeOf<{ identify: string }>().not.toMatchTypeOf<ReportRecoilStateOptions>();
    expectTypeOf<{
      identify: (key: number) => string;
    }>().not.toMatchTypeOf<ReportRecoilStateOptions>();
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
          <Reads atoms={[cartAtom]} />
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
