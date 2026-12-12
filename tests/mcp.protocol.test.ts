import { describe, it, expect } from 'vitest';
import { EventStore } from '../src/mcp/eventStore';
import { createRpcHandler } from '../src/mcp/protocol';

const SERVER_INFO = { name: 'rocket-state', version: '9.9.9' };

/** What a client of the revision without handshake puts in every request. */
const STATELESS_META = {
  'io.modelcontextprotocol/protocolVersion': '2026-07-28',
  'io.modelcontextprotocol/clientCapabilities': {},
  'io.modelcontextprotocol/clientInfo': { name: 'test client', version: '1' },
};

function createHandler() {
  const store = new EventStore(0);
  store.receive({
    session: { id: 'session-1', name: 'Shop', startedAt: 0 },
    first: 1,
    events: [{ at: 5, source: 'pod', identify: 'Cart', value: { items: 1 } }],
  });
  return { store, handleRpc: createRpcHandler(store, SERVER_INFO) };
}

function request(id: number | string, method: string, params?: Record<string, unknown>) {
  return params === undefined
    ? { jsonrpc: '2.0', id, method }
    : { jsonrpc: '2.0', id, method, params };
}

describe('the protocol with a handshake (revisions up to 2025-11-25)', () => {
  it('answers initialize with the revision asked for, its tools capability, name, version and instructions', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc(
      request(1, 'initialize', {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'test client', version: '1' },
      }),
    );

    expect(outcome.httpStatus).toBe(200);
    expect(outcome.reply).toMatchObject({
      jsonrpc: '2.0',
      id: 1,
      result: {
        protocolVersion: '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'rocket-state', version: '9.9.9' },
      },
    });
    const result = (outcome.reply as { result: { instructions: string } }).result;
    expect(result.instructions).toContain('get_state');
  });

  it('answers a revision it does not know with the newest one it does', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc(request(1, 'initialize', { protocolVersion: '1999-01-01' }));

    expect((outcome.reply as { result: { protocolVersion: string } }).result.protocolVersion).toBe(
      '2025-11-25',
    );
  });

  it('sends nothing back for a notification', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc({ jsonrpc: '2.0', method: 'notifications/initialized' });

    expect(outcome).toEqual({ httpStatus: 202 });
  });

  it('answers ping with an empty result', async () => {
    const { handleRpc } = createHandler();

    expect((await handleRpc(request('p', 'ping'))).reply).toEqual({
      jsonrpc: '2.0',
      id: 'p',
      result: {},
    });
  });

  it('lists the eight tools', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc(request(2, 'tools/list'));

    const result = (
      outcome.reply as { result: { tools: Array<{ name: string }>; resultType?: string } }
    ).result;
    expect(result.tools.map((tool) => tool.name)).toEqual([
      'status',
      'start_server',
      'stop_server',
      'get_state',
      'find_in_state',
      'list_events',
      'get_event',
      'wait_for_event',
    ]);
    expect(result.resultType).toBeUndefined();
  });

  it('lists with a tool what it declares to a client beyond the protocol, which another client ignores', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc(request(2, 'tools/list'));

    const { tools } = (
      outcome.reply as { result: { tools: Array<{ name: string; _meta?: unknown }> } }
    ).result;
    expect(tools.find((tool) => tool.name === 'get_state')?._meta).toEqual({
      'anthropic/maxResultSizeChars': 60000,
    });
    expect(tools.find((tool) => tool.name === 'status')).not.toHaveProperty('_meta');
  });

  it('returns what a tool found as text for the model and as it is', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc(request(3, 'tools/call', { name: 'get_state', arguments: {} }));

    const result = (
      outcome.reply as {
        result: {
          content: Array<{ type: string; text: string }>;
          structuredContent: unknown;
          isError: boolean;
        };
      }
    ).result;
    expect(result.isError).toBe(false);
    expect(result.structuredContent).toEqual({ cursor: '1-1', state: { Cart: { items: 1 } } });
    expect(result.content[0].type).toBe('text');
    expect(JSON.parse(result.content[0].text)).toEqual(result.structuredContent);
  });

  it('calls a tool that is given no arguments at all', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc(request(3, 'tools/call', { name: 'status' }));

    expect((outcome.reply as { result: { isError: boolean } }).result.isError).toBe(false);
  });

  it('returns a wrong argument as a result the model can read, marked as an error', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc(
      request(4, 'tools/call', { name: 'get_event', arguments: { id: 99 } }),
    );

    expect((outcome.reply as { result: unknown }).result).toEqual({
      content: [{ type: 'text', text: 'Event 99 is not held (events 1 to 1 are held)' }],
      isError: true,
    });
  });

  it('answers a tool that does not exist with "invalid params"', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc(
      request(5, 'tools/call', { name: 'drop_database', arguments: {} }),
    );

    expect(outcome.reply).toEqual({
      jsonrpc: '2.0',
      id: 5,
      error: { code: -32602, message: 'Unknown tool: drop_database' },
    });
  });

  it('answers a method that does not exist with "method not found"', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc(request(6, 'resources/list'));

    expect(outcome).toEqual({
      reply: {
        jsonrpc: '2.0',
        id: 6,
        error: { code: -32601, message: 'Method not found: resources/list' },
      },
      httpStatus: 200,
    });
  });

  it('answers what is not a JSON-RPC request with "invalid request"', async () => {
    const { handleRpc } = createHandler();

    for (const message of [null, 'text', { id: 1, method: 'ping' }, { jsonrpc: '2.0', id: 1 }]) {
      const outcome = await handleRpc(message);
      expect(outcome.httpStatus).toBe(400);
      expect(outcome.reply).toMatchObject({ id: null, error: { code: -32600 } });
    }
  });

  it('gives up a waiting tool when the client cancels the request, and sends no answer', async () => {
    const { handleRpc } = createHandler();
    const waiting = handleRpc(
      request(7, 'tools/call', { name: 'wait_for_event', arguments: { timeoutMs: 30_000 } }),
      undefined,
      'stdio',
    );

    await handleRpc(
      { jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 7 } },
      undefined,
      'stdio',
    );

    expect(await waiting).toEqual({ httpStatus: 202 });
  });

  it('ignores the cancellation of a request it is not answering', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc({
      jsonrpc: '2.0',
      method: 'notifications/cancelled',
      params: { requestId: 404 },
    });

    expect(outcome).toEqual({ httpStatus: 202 });
  });

  it('ends a waiting tool when the connection that asked is closed', async () => {
    const { handleRpc } = createHandler();
    const connection = new AbortController();
    const waiting = handleRpc(
      request(8, 'tools/call', { name: 'wait_for_event', arguments: { timeoutMs: 30_000 } }),
      connection.signal,
    );

    connection.abort();

    const result = (
      (await waiting).reply as { result: { structuredContent: { timedOut: boolean } } }
    ).result;
    expect(result.structuredContent.timedOut).toBe(true);
  });
});

describe('the protocol without a handshake (revision 2026-07-28)', () => {
  it('describes itself to server/discover', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc(request('d', 'server/discover', { _meta: STATELESS_META }));

    expect(outcome.httpStatus).toBe(200);
    expect(outcome.reply).toMatchObject({
      jsonrpc: '2.0',
      id: 'd',
      result: {
        resultType: 'complete',
        supportedVersions: ['2026-07-28'],
        capabilities: { tools: {} },
        _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'rocket-state', version: '9.9.9' } },
        cacheScope: 'public',
      },
    });
    const result = (outcome.reply as { result: { ttlMs: number; instructions: string } }).result;
    expect(result.ttlMs).toBeGreaterThan(0);
    expect(result.instructions).toContain('wait_for_event');
  });

  it('lists the tools, with how long the list may be kept', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc(request(1, 'tools/list', { _meta: STATELESS_META }));

    const result = (
      outcome.reply as {
        result: { resultType: string; tools: unknown[]; ttlMs: number; cacheScope: string };
      }
    ).result;
    expect(result.resultType).toBe('complete');
    expect(result.tools).toHaveLength(8);
    expect(result.ttlMs).toBeGreaterThan(0);
    expect(result.cacheScope).toBe('public');
  });

  it('calls a tool, and marks the result as complete', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc(
      request(2, 'tools/call', { name: 'status', arguments: {}, _meta: STATELESS_META }),
    );

    const result = (
      outcome.reply as { result: { resultType: string; structuredContent: { connected: boolean } } }
    ).result;
    expect(result.resultType).toBe('complete');
    expect(result.structuredContent.connected).toBe(true);
  });

  it('refuses a revision it does not speak, and says which it does', async () => {
    const { handleRpc } = createHandler();
    const meta = { ...STATELESS_META, 'io.modelcontextprotocol/protocolVersion': '2030-01-01' };

    const outcome = await handleRpc(request(3, 'tools/list', { _meta: meta }));

    expect(outcome).toEqual({
      reply: {
        jsonrpc: '2.0',
        id: 3,
        error: {
          code: -32022,
          message: 'Unsupported protocol version',
          data: { supported: ['2026-07-28'], requested: '2030-01-01' },
        },
      },
      httpStatus: 400,
    });
  });

  it('refuses a request that does not say what the client can do', async () => {
    const { handleRpc } = createHandler();
    const meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' };

    const outcome = await handleRpc(request(4, 'tools/list', { _meta: meta }));

    expect(outcome.httpStatus).toBe(400);
    expect(outcome.reply).toMatchObject({ id: 4, error: { code: -32602 } });
  });

  it('answers a method that does not exist with "method not found" and status 404', async () => {
    const { handleRpc } = createHandler();

    const outcome = await handleRpc(request(5, 'ping', { _meta: STATELESS_META }));

    // (`ping` is still answered: a method both generations may send)
    expect(outcome.httpStatus).toBe(200);

    const unknown = await handleRpc(request(6, 'prompts/list', { _meta: STATELESS_META }));

    expect(unknown.httpStatus).toBe(404);
    expect(unknown.reply).toMatchObject({ id: 6, error: { code: -32601 } });
  });
});
