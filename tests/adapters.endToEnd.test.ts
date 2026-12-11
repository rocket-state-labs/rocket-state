import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { pod, restorePods } from '../src';
import { rocketStateMcp } from '../src/adapters';
import { reportZustandStore } from '../src/adapters/zustand';
import { rocketStateReduxDevTools } from '../src/devtools';
import { startMcpServerUnderTest, type McpServerUnderTest } from './helpers/mcpServer';
import { createTestStore } from './adapters.zustandStores';

/**
 * The whole way for an app that has pods and a store of another library: both report
 * across a real connection to a real server, in one session, and a client reads them
 * with the tools a coding agent has. (An app without pods: `adapters.zustand.endToEnd`.)
 */

let server: McpServerUnderTest;
const stops: Array<() => void> = [];

beforeEach(async () => {
  server = await startMcpServerUnderTest();
});

afterEach(async () => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  rocketStateReduxDevTools.disable();
  restorePods();
  await server.stop();
});

interface CartState {
  items: Array<{ id: number; qty: number }>;
  total: number;
  setTotal: (total: number) => void;
}

function createCartStore() {
  return createTestStore<CartState>((set) => ({
    items: [],
    total: 0,
    setTotal: (total) => set({ total }),
  }));
}

describe('an app with pods and a store of another library', () => {
  it('shows both in one session, each under its label', async () => {
    rocketStateReduxDevTools.enable({ name: 'Shop', mcp: { port: server.port } });
    const user$ = pod({ name: 'Ada' }, { identify: 'User' });
    const cartStore = createCartStore();
    stops.push(reportZustandStore(cartStore, { identify: 'Cart' }));

    user$.name.set('Grace');
    cartStore.getState().setTotal(5);
    await server.callTool('wait_for_event', { since: '0-0', match: 'pod/User' });
    const listed = await server.callTool('list_events');

    expect((listed.events as Array<{ type: string }>).map((event) => event.type)).toEqual([
      'zustand/Cart',
      'pod/User',
      'zustand/Cart',
    ]);
    expect((await server.callTool('get_state')).state).toEqual({
      Cart: { items: [], total: 5, setTotal: { __type: 'Function', value: 'setTotal' } },
      User: { name: 'Grace' },
    });
  });
});
