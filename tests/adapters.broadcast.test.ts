import { describe, it, expect, vi, afterEach } from 'vitest';
import { broadcast, rocketStateMcp } from '../src/adapters';
import { reportState, type StateReport } from '../src/adapters/reportedState';
import { rocketStateReduxDevTools } from '../src/devtools';
import { captureRequests, eventTypes, sentEvents, untilSent } from './helpers/mcpRequests';
import { startMcpServerUnderTest } from './helpers/mcpServer';

const connected: StateReport[] = [];

afterEach(() => {
  connected.splice(0).forEach((stateReport) => stateReport.stopReporting());
  rocketStateMcp.disable();
  rocketStateReduxDevTools.disable();
  vi.unstubAllGlobals();
});

describe('broadcast() of rocket-state/adapters', () => {
  it('reports an event of the app, with its payload', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    broadcast('checkout started', { cartId: 'c1' });
    await untilSent();

    expect(sentEvents(requests)).toMatchObject([
      { source: 'broadcast', identify: 'checkout started', action: { cartId: 'c1' } },
    ]);
    expect('origin' in sentEvents(requests)[0]).toBe(false);
  });

  it('says where it came from when it is told', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    broadcast('saved', undefined, 'Toolbar');
    await untilSent();

    const [saved] = sentEvents(requests);
    expect(saved).toMatchObject({ identify: 'saved', origin: 'Toolbar' });
    expect('action' in saved).toBe(false);
  });

  it('changes nothing of the state the server holds', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connected.push(reportState('zustand', 'Cart', () => ({ items: 1 })));
    broadcast('Cart', { items: 99 });
    await untilSent();

    expect(requests[0].batch.state).toEqual({ Cart: { items: 1 } });
  });

  it('does nothing while no session is on, and keeps nothing for the next', async () => {
    const requests = captureRequests();
    broadcast('app started');
    rocketStateMcp.enable();
    await untilSent();

    expect(sentEvents(requests)).toEqual([]);
  });

  it('reports nothing for a name that is no string, and throws nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();

    expect(() => broadcast(null as never)).not.toThrow();
    expect(() => broadcast(Symbol('saved') as never)).not.toThrow();
    await untilSent();
    expect(sentEvents(requests)).toEqual([]);
  });

  it('is left out by `except`, by its name or by where it came from', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable({ except: ['heartbeat', 'Poller'] });
    broadcast('heartbeat');
    broadcast('refreshed', undefined, 'Poller');
    broadcast('saved');
    await untilSent();

    expect(eventTypes(requests)).toEqual(['broadcast/saved']);
  });

  it('reaches the session the bridge started, after the stores that session has not heard of', async () => {
    const requests = captureRequests();
    connected.push(reportState('zustand', 'Cart', () => ({ items: 1 })));
    rocketStateReduxDevTools.enable({ mcp: {} });
    broadcast('checkout started');
    await untilSent();

    expect(eventTypes(requests)).toEqual(['zustand/Cart', 'broadcast/checkout started']);
  });

  it('is listed by the server, with its payload and its origin', async () => {
    const server = await startMcpServerUnderTest();
    try {
      rocketStateMcp.enable({ port: server.port });
      broadcast('checkout started', { cartId: 'c1' }, 'CheckoutButton');
      const waited = await server.callTool('wait_for_event', {
        since: '0-0',
        match: 'broadcast/checkout started',
      });
      const [event] = waited.events as Array<Record<string, unknown>>;

      expect(event).toMatchObject({
        type: 'broadcast/checkout started',
        origin: 'CheckoutButton',
        action: { cartId: 'c1' },
      });
      expect((await server.callTool('get_state')).state).toEqual({});
    } finally {
      rocketStateMcp.disable();
      await server.stop();
    }
  });
});
