import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { useMemo, useReducer } from '../src/adapters/react';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';
import { act, cleanup, render } from './helpers/reactHarness';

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
