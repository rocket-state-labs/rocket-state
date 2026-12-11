import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { Report, useMemo, useReport } from '../src/adapters/react';
import { captureRequests, sentEvents, untilSent, type SentRequest } from './helpers/mcpRequests';
import { act, cleanup, render } from './helpers/reactHarness';

/** React 18 on: `useTransition`, `useDeferredValue`, `useSyncExternalStore`. */
const hasConcurrentHooks =
  typeof (React as { useSyncExternalStore?: unknown }).useSyncExternalStore === 'function';
const itOnReact18 = it.skipIf(!hasConcurrentHooks);

/** React 18's hooks, read as properties: React 16.8 and 17 have no such exports. */
const concurrentHooks = React as unknown as {
  useTransition(): [boolean, (work: () => void) => void];
  useDeferredValue<Value>(value: Value): Value;
  useSyncExternalStore<Value>(
    subscribe: (onChange: () => void) => () => void,
    read: () => Value,
  ): Value;
};

/** The label and value of every report sent, in order. */
function reportsSent(requests: SentRequest[]): Array<[string, unknown]> {
  return sentEvents(requests).map(({ identify, value }) => [identify, value]);
}

afterEach(async () => {
  cleanup();
  // (An unmounted hook ends its report once the turn is over)
  await untilSent();
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/** A library's provider, whose context the app reads only through the library's hook. */
const SessionContext = React.createContext({ user: 'guest' });
function useSession() {
  return React.useContext(SessionContext);
}

describe('useReport', () => {
  it('reports a context’s value, a provider of another library’s too, and each new one', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Greeting() {
      const session = useReport(useSession(), { identify: 'Session' });
      return <p>{session.user}</p>;
    }
    const { rerender, container } = render(
      <SessionContext.Provider value={{ user: 'ada' }}>
        <Greeting />
      </SessionContext.Provider>,
    );
    rerender(
      <SessionContext.Provider value={{ user: 'grace' }}>
        <Greeting />
      </SessionContext.Provider>,
    );
    await untilSent();

    expect(container.textContent).toBe('grace');
    expect(reportsSent(requests)).toEqual([
      ['Session', { user: 'ada' }],
      ['Session', { user: 'grace' }],
    ]);
    expect(sentEvents(requests).every((event) => event.source === 'useReport')).toBe(true);
  });

  it('returns the value it is given, so that it can wrap an expression', () => {
    const seen: unknown[] = [];
    const tags = ['tea'];
    function Tags() {
      seen.push(useReport(tags, { identify: 'Tags' }));
      return null;
    }
    render(<Tags />);

    expect(seen).toEqual([tags]);
    expect(seen[0]).toBe(tags);
  });

  it('reports a value worked out in render only when it is another one', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Total(props: { prices: number[]; theme: string }) {
      const total = useReport(
        props.prices.reduce((sum, price) => sum + price, 0),
        { identify: 'Total' },
      );
      return <p className={props.theme}>{total}</p>;
    }
    const { rerender } = render(<Total prices={[1, 2]} theme="light" />);
    rerender(<Total prices={[2, 1]} theme="dark" />);
    rerender(<Total prices={[5]} theme="dark" />);
    await untilSent();

    expect(reportsSent(requests)).toEqual([
      ['Total', 3],
      ['Total', 5],
    ]);
  });

  it('reports an object made anew in every render after every commit, and once wrapped in useMemo', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Filters(props: { sort: string; page: number }) {
      // (The React Compiler would keep the object while `sort` is the same)
      'use no memo';
      useReport({ sort: props.sort }, { identify: 'Every render' });
      const filters = useMemo(() => ({ sort: props.sort }), [props.sort]);
      useReport(filters, { identify: 'Memoised' });
      return <p>{props.page}</p>;
    }
    const { rerender } = render(<Filters sort="name" page={1} />);
    rerender(<Filters sort="name" page={2} />);
    await untilSent();

    expect(reportsSent(requests)).toEqual([
      ['Every render', { sort: 'name' }],
      ['Memoised', { sort: 'name' }],
      ['Every render', { sort: 'name' }],
    ]);
  });

  it('neither loops nor throws for an object with the same content made in every render', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let renders = 0;
    function Page(props: { page: number }) {
      renders += 1;
      useReport({ sort: 'name', page: props.page }, { identify: 'Filters' });
      return <p>{props.page}</p>;
    }
    const { rerender } = render(<Page page={1} />);
    rerender(<Page page={1} />);
    rerender(<Page page={1} />);
    await untilSent();

    expect(renders).toBe(3);
    expect(sentEvents(requests)).toHaveLength(3);
  });

  it('reports from a class component through <Report>', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    class Filters extends React.Component<{ sort: string }> {
      override render() {
        return <Report value={{ sort: this.props.sort }} identify="Filters" />;
      }
    }
    const { rerender, container } = render(<Filters sort="name" />);
    rerender(<Filters sort="price" />);
    await untilSent();

    expect(container.innerHTML).toBe('');
    expect(
      sentEvents(requests).map(({ source, identify, value }) => [source, identify, value]),
    ).toEqual([
      ['useReport', 'Filters', { sort: 'name' }],
      ['useReport', 'Filters', { sort: 'price' }],
    ]);
  });

  itOnReact18('reports useTransition’s isPending as React commits it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let startTabTransition: (work: () => void) => void = () => {};
    let setTab: (tab: string) => void = () => {};
    function Tabs() {
      const [tab, setTabState] = React.useState('home');
      const [isPending, startTransition] = concurrentHooks.useTransition();
      useReport(isPending, { identify: 'Tab pending' });
      startTabTransition = startTransition;
      setTab = setTabState;
      return <p>{tab}</p>;
    }
    render(<Tabs />);
    act(() => startTabTransition(() => setTab('cart')));
    await untilSent();

    expect(reportsSent(requests)).toEqual([
      ['Tab pending', false],
      ['Tab pending', true],
      ['Tab pending', false],
    ]);
  });

  itOnReact18('reports the value useDeferredValue hands back, as it catches up', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Results(props: { query: string }) {
      const shownQuery = useReport(concurrentHooks.useDeferredValue(props.query), {
        identify: 'Shown query',
      });
      return <p>{shownQuery}</p>;
    }
    const { rerender, container } = render(<Results query="te" />);
    rerender(<Results query="tea" />);
    await untilSent();

    expect(container.textContent).toBe('tea');
    expect(reportsSent(requests)).toEqual([
      ['Shown query', 'te'],
      ['Shown query', 'tea'],
    ]);
  });

  itOnReact18('reports the snapshot useSyncExternalStore handed over', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const listeners = new Set<() => void>();
    let online = true;
    const network = {
      subscribe(onChange: () => void) {
        listeners.add(onChange);
        return () => listeners.delete(onChange);
      },
      read: () => online,
    };
    function Status() {
      const isOnline = useReport(
        concurrentHooks.useSyncExternalStore(network.subscribe, network.read),
        {
          identify: 'Online',
        },
      );
      return <p>{isOnline ? 'online' : 'offline'}</p>;
    }
    render(<Status />);
    act(() => {
      online = false;
      listeners.forEach((onChange) => onChange());
    });
    await untilSent();

    expect(reportsSent(requests)).toEqual([
      ['Online', true],
      ['Online', false],
    ]);
  });

  it('reports what a data-fetching hook returned, and a router hook’s location', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    let answer: (user: string) => void = () => {};
    let navigate: (path: string) => void = () => {};
    // (Hooks as such libraries write them: their own state, handed back as one result)
    function useUser(id: number) {
      const [result, setResult] = React.useState({ status: 'loading', id });
      React.useEffect(() => {
        answer = (name) => setResult({ status: 'success', id, ...{ name } });
      }, [id]);
      return result;
    }
    function useLocation() {
      const [path, setPath] = React.useState('/');
      navigate = setPath;
      return path;
    }
    function Profile() {
      const path = useReport(useLocation(), { identify: 'Location' });
      const user = useReport(useUser(7), { identify: 'User 7' });
      return (
        <p>
          {path} {user.status}
        </p>
      );
    }
    render(<Profile />);
    act(() => answer('Ada'));
    act(() => navigate('/users/7'));
    await untilSent();

    expect(reportsSent(requests)).toEqual([
      ['Location', '/'],
      ['User 7', { status: 'loading', id: 7 }],
      ['User 7', { status: 'success', id: 7, name: 'Ada' }],
      ['Location', '/users/7'],
    ]);
  });

  it('reports the mount once in StrictMode', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Greeting() {
      useReport(useSession(), { identify: 'Session' });
      return null;
    }
    render(
      <React.StrictMode>
        <Greeting />
      </React.StrictMode>,
    );
    await untilSent();

    expect(reportsSent(requests)).toEqual([['Session', { user: 'guest' }]]);
  });

  it('stops reporting when the component unmounts', async () => {
    const requests = captureRequests();
    function Greeting() {
      useReport(useSession(), { identify: 'Session' });
      return null;
    }
    const { unmount } = render(<Greeting />);
    unmount();
    await untilSent();
    rocketStateMcp.enable();
    await untilSent();

    expect(sentEvents(requests)).toEqual([]);
  });

  it('tells a session that starts later what the last commit showed', async () => {
    const requests = captureRequests();
    function Total(props: { total: number }) {
      useReport(props.total, { identify: 'Total' });
      return null;
    }
    const { rerender } = render(<Total total={1} />);
    rerender(<Total total={2} />);
    rocketStateMcp.enable();
    await untilSent();

    expect(reportsSent(requests)).toEqual([['Total', 2]]);
  });

  it('renders on a server, reporting nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    function Greeting() {
      const session = useReport(useSession(), { identify: 'Session' });
      return <p>{session.user}</p>;
    }
    const html = renderToString(<Greeting />);
    await untilSent();

    expect(html).toContain('>guest</p>');
    expect(sentEvents(requests)).toEqual([]);
  });
});
