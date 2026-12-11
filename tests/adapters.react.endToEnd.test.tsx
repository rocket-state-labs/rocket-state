import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import {
  reportRootErrors,
  useActionState,
  useMemo,
  useOptimistic,
  useReducer,
  useReport,
  useState,
  type RootErrorHandlers,
} from '../src/adapters/react';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';
import { act, cleanup, ErrorBoundary, render } from './helpers/reactHarness';

/**
 * The whole way for an app that keeps its state in React's own hooks: a click dispatches,
 * the commit is reported across a real connection to a real server, and a client reads
 * it back with the tools a coding agent has.
 */

let server: McpServerUnderTest;

beforeEach(async () => {
  server = await startMcpServerUnderTest();
});

afterEach(async () => {
  cleanup();
  rocketStateMcp.disable();
  await server.stop();
});

interface Line {
  sku: string;
  qty: number;
}
type CartAction = { type: 'add'; sku: string } | { type: 'remove'; sku: string };

function cartReducer(lines: Line[], action: CartAction): Line[] {
  if (action.type === 'remove') {
    return lines.filter((line) => line.sku !== action.sku);
  }
  const existing = lines.find((line) => line.sku === action.sku);
  if (existing === undefined) {
    return [...lines, { sku: action.sku, qty: 1 }];
  }
  return lines.map((line) => (line === existing ? { ...line, qty: line.qty + 1 } : line));
}

function Shop() {
  const [lines, dispatch] = useReducer(cartReducer, [], { identify: 'Cart' });
  const count = useMemo(() => lines.reduce((total, line) => total + line.qty, 0), [lines], {
    identify: 'Cart count',
  });
  return (
    <button type="button" onClick={() => dispatch({ type: 'add', sku: 'tea' })}>
      {count}
    </button>
  );
}

describe('an app that keeps its state in React’s hooks, reporting to the MCP server', () => {
  it('lets a client see the state, and what one click dispatched and changed', async () => {
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const { container } = render(<Shop />);
    await server.callTool('wait_for_event', { since: '0-0', match: 'useMemo/Cart count' });
    const { cursor, state } = await server.callTool('get_state');
    expect(state).toEqual({ Cart: [], 'Cart count': 0 });

    act(() => container.querySelector('button')?.click());
    act(() => container.querySelector('button')?.click());

    await server.callTool('wait_for_event', { since: cursor, match: 'useMemo/Cart count' });
    const listed = await server.callTool('list_events', { since: cursor });
    const events = listed.events as Array<Record<string, unknown>>;
    expect(events.map((event) => event.type)).toEqual([
      'useReducer/Cart',
      'useMemo/Cart count',
      'useReducer/Cart',
      'useMemo/Cart count',
    ]);
    expect(events[2].changed).toEqual(['Cart[0].qty']);

    const detail = await server.callTool('get_event', { id: events[2].id });
    expect(detail.action).toEqual({ type: 'add', sku: 'tea' });
    expect(detail.changes).toEqual([{ path: 'Cart[0].qty', before: 1, after: 2 }]);
    expect((await server.callTool('get_state', { path: 'Cart count' })).state).toBe(2);
    expect(container.textContent).toBe('2');
  });
});

/** React 19 only: forms with actions, and optimistic state. */
const hasActions = typeof (React as { useActionState?: unknown }).useActionState === 'function';
type AsyncAct = (work: () => Promise<void>) => Promise<void>;

/** Runs `work` inside React's `act` that awaits, so async actions settle. */
async function actAndWait(work: () => void | Promise<void>): Promise<void> {
  await (React as unknown as { act: AsyncAct }).act(async () => {
    await work();
  });
}

describe('what a client sees of the hooks that report other values', () => {
  it('reads a context’s value reported with useReport, and its change', async () => {
    const ThemeContext = React.createContext('light');
    function Toolbar() {
      const theme = useReport(React.useContext(ThemeContext), { identify: 'Theme' });
      return <p>{theme}</p>;
    }
    rocketStateMcp.enable({ name: 'Shop', port: server.port });
    const { rerender } = render(
      <ThemeContext.Provider value="light">
        <Toolbar />
      </ThemeContext.Provider>,
    );
    await server.callTool('wait_for_event', { since: '0-0', match: 'useReport/Theme' });
    const { cursor } = await server.callTool('get_state');
    rerender(
      <ThemeContext.Provider value="dark">
        <Toolbar />
      </ThemeContext.Provider>,
    );
    await server.callTool('wait_for_event', { since: cursor, match: 'useReport/Theme' });
    const listed = await server.callTool('list_events', { since: cursor });
    const [event] = listed.events as Array<Record<string, unknown>>;
    const detail = await server.callTool('get_event', { id: event.id });

    expect(detail.changes).toEqual([{ path: 'Theme', before: 'light', after: 'dark' }]);
    expect((await server.callTool('get_state', { path: 'Theme' })).state).toBe('dark');
  });

  it.skipIf(!hasActions)(
    'reads which form entries a submission sent, that it was pending, and the state it led to',
    async () => {
      let answer: () => void = () => {};
      async function signUp(_previous: string, form: FormData): Promise<string> {
        await new Promise<void>((resolve) => {
          answer = resolve;
        });
        return `Welcome ${String(form.get('email'))}`;
      }
      function SignUp() {
        const [message, submit] = useActionState(signUp, '', { identify: 'Sign-up' });
        return (
          <form action={submit}>
            <input name="email" defaultValue="ada@example.com" />
            <output>{message}</output>
          </form>
        );
      }
      rocketStateMcp.enable({ name: 'Shop', port: server.port });
      const { container } = render(<SignUp />);
      await server.callTool('wait_for_event', { since: '0-0', match: 'useActionState/Sign-up' });
      const { cursor } = await server.callTool('get_state');
      await actAndWait(() => container.querySelector('form')?.requestSubmit());
      await actAndWait(() => answer());
      await server.callTool('wait_for_event', { since: cursor, match: 'useActionState/Sign-up' });
      const listed = await server.callTool('list_events', { since: cursor });
      const events = listed.events as Array<Record<string, unknown>>;
      const details = await Promise.all(
        events.map((event) => server.callTool('get_event', { id: event.id })),
      );

      expect(details.map((detail) => [detail.action, detail.changes])).toEqual([
        [{ email: 'ada@example.com' }, [{ path: 'Sign-up.isPending', before: false, after: true }]],
        [
          { email: 'ada@example.com' },
          [
            { path: 'Sign-up.state', before: '', after: 'Welcome ada@example.com' },
            { path: 'Sign-up.isPending', before: true, after: false },
          ],
        ],
      ]);
    },
  );

  it.skipIf(!hasActions)(
    'reads the optimistic state with what the setter was given, then the settled one',
    async () => {
      let send: (text: string) => Promise<void> = async () => {};
      function Thread() {
        const [messages, setMessages] = React.useState<string[]>([]);
        const [shown, addShown] = useOptimistic(
          messages,
          (list: string[], text: string) => [...list, `${text} (sending)`],
          { identify: 'Messages shown' },
        );
        send = async (text) => {
          addShown(text);
          await Promise.resolve();
          React.startTransition(() => setMessages((saved) => [...saved, text]));
        };
        return <p>{shown.join()}</p>;
      }
      rocketStateMcp.enable({ name: 'Shop', port: server.port });
      render(<Thread />);
      await server.callTool('wait_for_event', {
        since: '0-0',
        match: 'useOptimistic/Messages shown',
      });
      const { cursor } = await server.callTool('get_state');
      await actAndWait(() => React.startTransition(() => send('hi')));
      await server.callTool('wait_for_event', {
        since: cursor,
        match: 'useOptimistic/Messages shown',
      });
      const listed = await server.callTool('list_events', { since: cursor });
      const events = listed.events as Array<Record<string, unknown>>;
      const details = await Promise.all(
        events.map((event) => server.callTool('get_event', { id: event.id })),
      );

      expect(details.map((detail) => [detail.action, detail.origin])).toEqual([
        ['hi', undefined],
        [undefined, 'settled'],
      ]);
      expect((await server.callTool('get_state', { path: 'Messages shown' })).state).toEqual({
        state: ['hi'],
        isOptimistic: false,
      });
    },
  );
});

/** React 19.1 and later, in development: the owner stack that names who made a call. */
const hasOwnerStack =
  typeof (React as { captureOwnerStack?: unknown }).captureOwnerStack === 'function';

interface ClientModule {
  createRoot(
    container: Element,
    options?: RootErrorHandlers,
  ): { render(element: React.ReactElement): void; unmount(): void };
}

describe('what a client sees of who made a change, and of what React caught', () => {
  it.skipIf(!hasOwnerStack)(
    'reads the component whose button called a setter handed down to it, as the origin',
    async () => {
      function AddButton(props: { onAdd: () => void }) {
        return (
          <button type="button" onClick={props.onAdd}>
            Add
          </button>
        );
      }
      function Basket() {
        const [count, setCount] = useState(0, { identify: 'Basket count' });
        return (
          <>
            <b>{count}</b>
            <AddButton onAdd={() => setCount((previous) => previous + 1)} />
          </>
        );
      }
      rocketStateMcp.enable({ name: 'Shop', port: server.port });
      const { container } = render(<Basket />);
      await server.callTool('wait_for_event', { since: '0-0', match: 'useState/Basket count' });
      const { cursor } = await server.callTool('get_state');
      act(() => container.querySelector('button')?.click());
      await server.callTool('wait_for_event', { since: cursor, match: 'useState/Basket count' });
      const listed = await server.callTool('list_events', { since: cursor });
      const byOrigin = await server.callTool('list_events', { since: cursor, match: 'addbutton' });

      expect(listed.events).toEqual([
        expect.objectContaining({
          type: 'useState/Basket count',
          origin: 'AddButton',
          changed: ['Basket count'],
        }),
      ]);
      expect(byOrigin.events).toEqual(listed.events);
    },
  );

  it.skipIf(!hasActions)(
    'reads an error an error boundary caught, with the components around it, and counts it',
    async () => {
      function Profile(): React.ReactElement {
        throw new TypeError('user is undefined');
      }
      const specifier = 'react-dom/client';
      const client = (await import(/* @vite-ignore */ specifier)) as ClientModule;
      const container = document.createElement('div');
      rocketStateMcp.enable({ name: 'Shop', port: server.port });
      const root = client.createRoot(container, reportRootErrors({ onCaughtError: () => {} }));
      act(() =>
        root.render(
          <ErrorBoundary>
            <Profile />
          </ErrorBoundary>,
        ),
      );
      const waited = await server.callTool('wait_for_event', { since: '0-0', error: true });
      const listed = await server.callTool('list_events', { since: '0-0', error: true });
      const status = await server.callTool('status');
      act(() => root.unmount());

      expect(waited.events).toEqual(listed.events);
      expect(listed.events).toEqual([
        expect.objectContaining({
          type: 'error/react caught',
          error: 'TypeError: user is undefined',
          action: {
            message: 'user is undefined',
            name: 'TypeError',
            components: ['Profile', 'ErrorBoundary'],
          },
        }),
      ]);
      expect(status).toEqual(
        expect.objectContaining({
          errorEvents: 1,
          latestError: expect.objectContaining({ type: 'error/react caught' }),
        }),
      );
    },
  );
});
