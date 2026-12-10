import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PassThrough } from 'node:stream';
import { describe, it, expect, afterEach } from 'vitest';
import { startMcpServer, type RunningMcpServer } from '../src/mcp/command';
import { EventStore } from '../src/mcp/eventStore';
import { createRpcHandler } from '../src/mcp/protocol';
import type { ServerControl } from '../src/mcp/serverControl';
import type { WireBatch, WireEvent } from '../src/mcp/wire';

const HOST = '127.0.0.1';
const SERVER_INFO = { name: 'rocket-state', version: '9.9.9' };

function podEvent(identify: string, value: unknown, origin?: string): WireEvent {
  return origin === undefined
    ? { at: 1000, source: 'pod', identify, value }
    : { at: 1000, source: 'pod', identify, value, origin };
}

function batch(
  sessionId: string,
  first: number,
  events: WireEvent[],
  more: Partial<WireBatch> = {},
) {
  const session = { id: sessionId, name: sessionId, startedAt: 900 };
  return { session, first, events, ...more } satisfies WireBatch;
}

function waitCall(id: number | string, timeoutMs = 30_000) {
  return {
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name: 'wait_for_event', arguments: { timeoutMs } },
  };
}

function cancel(requestId: number | string) {
  return { jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId } };
}

/** What a tool call answered: the result as it is, or `undefined` for a call given up. */
function structured(outcome: { reply?: Record<string, unknown> }): Record<string, unknown> {
  const result = outcome.reply?.result as { structuredContent: Record<string, unknown> };
  return result.structuredContent;
}

describe('a cancellation ends a request of its own client only', () => {
  it('leaves the wait of another client that used the same request id', async () => {
    const handleRpc = createRpcHandler(new EventStore(0), SERVER_INFO);
    const firstWait = handleRpc(waitCall(1), undefined, 'first console');
    const secondWait = handleRpc(waitCall(1, 40), undefined, 'second console');

    await handleRpc(cancel(1), undefined, 'first console');

    expect(await firstWait).toEqual({ httpStatus: 202 });
    expect(structured(await secondWait).timedOut).toBe(true);
  });

  it('ends nothing when it cannot tell which client sent it', async () => {
    const handleRpc = createRpcHandler(new EventStore(0), SERVER_INFO);
    const waiting = handleRpc(waitCall(1, 40), undefined, 'console');
    const unnamedWait = handleRpc(waitCall(2, 40));

    await handleRpc(cancel(1));
    await handleRpc(cancel(2));

    expect(structured(await waiting).timedOut).toBe(true);
    expect(structured(await unnamedWait).timedOut).toBe(true);
  });

  it('ends the newer request when a client sends an id again while the first is answered', async () => {
    const handleRpc = createRpcHandler(new EventStore(0), SERVER_INFO);
    const quickWait = handleRpc(waitCall(1, 10), undefined, 'console');
    const longWait = handleRpc(waitCall(1), undefined, 'console');
    await quickWait;

    await handleRpc(cancel(1), undefined, 'console');

    expect(await longWait).toEqual({ httpStatus: 202 });
  });
});

/** A server whose start and stop take a moment, and say what was asked of them, in order. */
function createSlowControl() {
  const calls: string[] = [];
  let port: number | undefined = 4000;
  const control: ServerControl = {
    get url() {
      return port === undefined ? undefined : `http://${HOST}:${port}`;
    },
    async start(wantedPort) {
      calls.push(`start ${wantedPort} begins`);
      await new Promise((resolve) => setTimeout(resolve, 20));
      if (wantedPort === 1) {
        throw new Error('Port 1 may not be used');
      }
      port = wantedPort ?? port;
      calls.push(`start ${wantedPort} ends`);
    },
    async stop() {
      calls.push('stop begins');
      await new Promise((resolve) => setTimeout(resolve, 20));
      port = undefined;
      calls.push('stop ends');
    },
  };
  return { control, calls };
}

function controlCall(id: number, name: string, toolArguments: Record<string, unknown> = {}) {
  return { jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: toolArguments } };
}

describe('start_server and stop_server sent at once', () => {
  it('run one after the other, and the second answers as a call made after the first', async () => {
    const { control, calls } = createSlowControl();
    const handleRpc = createRpcHandler(new EventStore(0), SERVER_INFO, control);

    const answers = await Promise.all([
      handleRpc(controlCall(1, 'start_server', { port: 5000 })),
      handleRpc(controlCall(2, 'start_server', { port: 5000 })),
      handleRpc(controlCall(3, 'stop_server')),
      handleRpc(controlCall(4, 'stop_server')),
    ]);

    expect(calls).toEqual([
      'start 5000 begins',
      'start 5000 ends',
      'start 5000 begins',
      'start 5000 ends',
      'stop begins',
      'stop ends',
      'stop begins',
      'stop ends',
    ]);
    expect(answers.map(structured).map((result) => result.note)).toEqual([
      undefined,
      'It was already running.',
      undefined,
      'It was already stopped.',
    ]);
  });

  it('runs the next call after one that failed', async () => {
    const { control } = createSlowControl();
    const handleRpc = createRpcHandler(new EventStore(0), SERVER_INFO, control);

    const [failed, started] = await Promise.all([
      handleRpc(controlCall(1, 'start_server', { port: 1 })),
      handleRpc(controlCall(2, 'start_server', { port: 5000 })),
    ]);

    expect((failed.reply?.result as { isError: boolean }).isError).toBe(true);
    expect(structured(started)).toMatchObject({ running: true, url: `http://${HOST}:5000` });
  });
});

describe('sessions the server saw replaced, coming back at once', () => {
  it('keeps what each of them reported while it waits for their state', () => {
    const store = new EventStore(0);
    for (const tab of ['A', 'B', 'C']) {
      store.receive(batch(tab, 1, [], { state: { Showcase: 1 } }));
    }
    store.receive(batch('A', 2, [podEvent('Showcase', 8, 'A confirmed rope')]));
    store.receive(batch('B', 2, [podEvent('Showcase', 5, 'B confirmed buckets')]));

    store.receive(batch('A', 3, [], { state: { Showcase: 8 } }));

    expect(store.session?.id).toBe('A');
    expect(store.events.map((event) => event.origin)).toEqual(['A confirmed rope']);
    expect(store.state.get('Showcase')).toBe(8);
  });

  it('keeps the newest ten batches of one session', () => {
    const store = new EventStore(0);
    store.receive(batch('A', 1, [], { state: {} }));
    store.receive(batch('B', 1, [], { state: {} }));
    for (let number = 1; number <= 12; number++) {
      store.receive(batch('A', number, [podEvent('Stock', number)]));
    }

    store.receive(batch('A', 13, [], { state: { Stock: 12 } }));

    expect(store.events.map((event) => event.value)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  /** A hundred and one sessions replaced, each of the two oldest holding one report. */
  function storeThatForgetsTheOldest(): EventStore {
    const store = new EventStore(0);
    for (let number = 0; number < 100; number++) {
      store.receive(batch(`tab-${number}`, 1, [], { state: {} }));
    }
    store.receive(batch('current', 1, [], { state: {} }));
    store.receive(batch('tab-0', 2, [podEvent('Stock', 0)]));
    store.receive(batch('tab-1', 2, [podEvent('Stock', 1)]));
    // (Remembered as replaced: the last hundred, so tab-0 is forgotten)
    store.receive(batch('next', 1, [], { state: {} }));
    return store;
  }

  it('lets go of what it held for a session it no longer remembers as replaced', () => {
    const store = storeThatForgetsTheOldest();

    store.receive(batch('tab-0', 3, [], { state: { Stock: 0 } }));

    expect(store.events).toEqual([]);
  });

  it('keeps what it held for the oldest session it remembers, when that one takes over', () => {
    const store = storeThatForgetsTheOldest();

    store.receive(batch('tab-1', 3, [], { state: { Stock: 1 } }));

    expect(store.events.map((event) => event.value)).toEqual([1]);
  });
});

describe('what an event changed, after reports that never arrived', () => {
  it('is what its own report changed, when the batch says what the pod held before it', () => {
    const store = new EventStore(0);
    store.receive(
      batch('station', 1, [podEvent('Packing', { boxes: 1, labels: 1 })], { state: {} }),
    );

    // Report 2 (boxes: 2, "Receive boxes") never arrived
    store.receive(
      batch('station', 3, [podEvent('Packing', { boxes: 2, labels: 2 }, 'Print labels')], {
        state: { Packing: { boxes: 2, labels: 2 } },
        stateBefore: { Packing: { boxes: 2, labels: 1 } },
      }),
    );

    expect(store.events[1].changes).toEqual([{ path: 'Packing.labels', before: 1, after: 2 }]);
    expect(store.missedCount).toBe(1);
    expect(store.state.get('Packing')).toEqual({ boxes: 2, labels: 2 });
  });

  it('is measured from the value before the batch for every pod it names, and from what was known for the rest', () => {
    const store = new EventStore(0);
    store.receive(
      batch('station', 1, [podEvent('Boxes', 1), podEvent('Labels', 1)], {
        state: { Boxes: 1, Labels: 1 },
      }),
    );

    store.receive(
      batch('station', 4, [podEvent('Boxes', 3), podEvent('Labels', 2)], {
        state: { Boxes: 3, Labels: 2 },
        stateBefore: { Boxes: 2 },
      }),
    );

    expect(store.events.map((event) => event.changes)).toEqual([
      [{ path: 'Boxes', after: 1 }],
      [{ path: 'Labels', after: 1 }],
      [{ path: 'Boxes', before: 2, after: 3 }],
      [{ path: 'Labels', before: 1, after: 2 }],
    ]);
  });
});

const runningServers: RunningMcpServer[] = [];

afterEach(async () => {
  await Promise.all(runningServers.splice(0).map((server) => server.stop()));
});

async function startServer(port = 0, input = new PassThrough(), output = new PassThrough()) {
  const server = await startMcpServer({ port, host: HOST, usesStdio: true }, '9.9.9', {
    input,
    output,
    log: () => {},
  });
  runningServers.push(server);
  return server;
}

function postMcp(port: number, body: unknown, headers: Record<string, string> = {}) {
  return fetch(`http://${HOST}:${port}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

const INITIALIZE = {
  jsonrpc: '2.0',
  id: 0,
  method: 'initialize',
  params: {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'c', version: '1' },
  },
};

describe('MCP over HTTP, with two clients', () => {
  it('gives a client with a handshake a session id, and nothing else one', async () => {
    const server = await startServer();

    const opened = await postMcp(server.port, INITIALIZE);
    const pinged = await postMcp(server.port, { jsonrpc: '2.0', id: 1, method: 'ping' });

    expect(opened.headers.get('mcp-session-id')).toMatch(/^[0-9a-f-]{36}$/);
    expect(pinged.headers.get('mcp-session-id')).toBeNull();
  });

  it('ends the wait of the client that cancelled it, and not the same request of another', async () => {
    const server = await startServer();
    const first = (await postMcp(server.port, INITIALIZE)).headers.get('mcp-session-id') ?? '';
    const second = (await postMcp(server.port, INITIALIZE)).headers.get('mcp-session-id') ?? '';
    const firstWait = postMcp(server.port, waitCall(1), { 'Mcp-Session-Id': first });
    const secondWait = postMcp(server.port, waitCall(1, 300), { 'Mcp-Session-Id': second });
    await new Promise((resolve) => setTimeout(resolve, 30));

    const cancelled = await postMcp(server.port, cancel(1), { 'Mcp-Session-Id': first });
    server.store.receive(
      batch('shop', 1, [podEvent('Shipment', 9, 'Scan shipment')], { state: {} }),
    );

    expect(cancelled.status).toBe(202);
    expect((await firstWait).status).toBe(202);
    const answer = (await (await secondWait).json()) as {
      result: { structuredContent: { events: WireEvent[] } };
    };
    expect(answer.result.structuredContent.events.map((event) => event.origin)).toEqual([
      'Scan shipment',
    ]);
  });

  it('lets no cancellation of a client without a session end a wait', async () => {
    const server = await startServer();
    const waiting = postMcp(server.port, waitCall(1, 80));
    await new Promise((resolve) => setTimeout(resolve, 30));

    await postMcp(server.port, cancel(1));

    expect((await waiting).status).toBe(200);
  });

  it('gives a session id no meaning for the revision without handshake, which cancels by closing', async () => {
    const server = await startServer();
    const meta = {
      'io.modelcontextprotocol/protocolVersion': '2026-07-28',
      'io.modelcontextprotocol/clientCapabilities': {},
    };
    const headers = {
      'Mcp-Session-Id': 'made-up',
      'MCP-Protocol-Version': '2026-07-28',
      'Mcp-Method': 'tools/call',
      'Mcp-Name': 'wait_for_event',
    };
    const call = waitCall(1, 80);
    const waiting = postMcp(
      server.port,
      { ...call, params: { ...call.params, _meta: meta } },
      headers,
    );
    await new Promise((resolve) => setTimeout(resolve, 30));

    await postMcp(server.port, cancel(1), { 'Mcp-Session-Id': 'made-up' });

    expect((await waiting).status).toBe(200);
  });
});

/** Writes the lines in one write, and resolves with the answers by id once all have come. */
async function sendAtOnce(
  input: PassThrough,
  output: PassThrough,
  calls: Array<[name: string, toolArguments?: Record<string, unknown>]>,
): Promise<Array<Record<string, unknown>>> {
  const answers = new Map<number, Record<string, unknown>>();
  let unread = '';
  const allAnswered = new Promise<void>((resolve) => {
    output.on('data', (chunk) => {
      unread += String(chunk);
      const lines = unread.split('\n');
      unread = lines.pop() ?? '';
      for (const line of lines.filter((text) => text !== '')) {
        const message = JSON.parse(line) as {
          id: number;
          result: { structuredContent: Record<string, unknown> };
        };
        answers.set(message.id, message.result.structuredContent);
      }
      if (answers.size === calls.length) {
        resolve();
      }
    });
  });
  input.write(
    calls
      .map(
        ([name, toolArguments = {}], index) =>
          `${JSON.stringify(controlCall(index + 1, name, toolArguments))}\n`,
      )
      .join(''),
  );
  await allAnswered;
  return calls.map((_call, index) => answers.get(index + 1) ?? {});
}

async function findFreePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, HOST, resolve));
  const port = (probe.address() as AddressInfo).port;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

function watchStopped(server: RunningMcpServer): () => boolean {
  let hasStopped = false;
  void server.stopped.then(() => {
    hasStopped = true;
  });
  return () => hasStopped;
}

describe('the server, asked to start and stop in one write', () => {
  it('starts once for two start_server calls on a free port, answers both, and keeps running', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const server = await startServer(0, input, output);
    const hasStopped = watchStopped(server);
    const port = await findFreePort();

    const answers = await sendAtOnce(input, output, [
      ['start_server', { port }],
      ['start_server', { port }],
    ]);
    await new Promise((resolve) => setTimeout(resolve, 120));

    const url = `http://${HOST}:${port}`;
    expect(answers).toMatchObject([
      { running: true, url },
      { running: true, url, note: 'It was already running.' },
    ]);
    expect((await sendAtOnce(input, output, [['status']]))[0]).toMatchObject({ url });
    expect((await fetch(`${url}/health`)).status).toBe(200);
    expect(hasStopped()).toBe(false);
  });

  it('stops and starts again for stop_server and start_server, and answers a second stop as already stopped', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const server = await startServer(0, input, output);
    const hasStopped = watchStopped(server);
    const url = `http://${HOST}:${server.port}`;

    const answers = await sendAtOnce(input, output, [
      ['stop_server'],
      ['stop_server'],
      ['start_server'],
    ]);

    expect(answers).toMatchObject([
      { running: false },
      { running: false, note: 'It was already stopped.' },
      { running: true, url },
    ]);
    expect((await fetch(`${url}/health`)).status).toBe(200);
    expect(hasStopped()).toBe(false);
  });

  it('takes a port over from an older server of ours once, for two calls that ask for it', async () => {
    const older = await startServer();
    const olderHasStopped = watchStopped(older);
    const input = new PassThrough();
    const output = new PassThrough();
    const server = await startServer(0, input, output);
    const hasStopped = watchStopped(server);
    const url = `http://${HOST}:${older.port}`;

    const answers = await sendAtOnce(input, output, [
      ['start_server', { port: older.port }],
      ['start_server', { port: older.port }],
    ]);

    expect(answers).toMatchObject([
      { running: true, url },
      { running: true, url, note: 'It was already running.' },
    ]);
    expect(olderHasStopped()).toBe(true);
    expect(hasStopped()).toBe(false);
    expect((await fetch(`${url}/health`)).status).toBe(200);
  });
});

describe('a start_server or stop_server given up while it waits for its turn', () => {
  it('does nothing, and the call after it runs and sees what the one before left', async () => {
    const { control, calls } = createSlowControl();
    const handleRpc = createRpcHandler(new EventStore(0), SERVER_INFO, control);

    const first = handleRpc(controlCall(1, 'start_server', { port: 5000 }), undefined, 'stdio');
    const given = handleRpc(controlCall(2, 'start_server', { port: 6000 }), undefined, 'stdio');
    const third = handleRpc(controlCall(3, 'start_server', { port: 5000 }), undefined, 'stdio');
    await handleRpc(cancel(2), undefined, 'stdio');

    expect(await given).toEqual({ httpStatus: 202 });
    expect(structured(await first)).toMatchObject({ url: `http://${HOST}:5000` });
    expect(structured(await third)).toMatchObject({ note: 'It was already running.' });
    expect(calls).toEqual([
      'start 5000 begins',
      'start 5000 ends',
      'start 5000 begins',
      'start 5000 ends',
    ]);
  });

  it('does not stop the server when the stop waited behind a start', async () => {
    const { control, calls } = createSlowControl();
    const handleRpc = createRpcHandler(new EventStore(0), SERVER_INFO, control);

    const started = handleRpc(controlCall(1, 'start_server', { port: 5000 }), undefined, 'stdio');
    const stopped = handleRpc(controlCall(2, 'stop_server'), undefined, 'stdio');
    await handleRpc(cancel(2), undefined, 'stdio');
    await started;

    expect(await stopped).toEqual({ httpStatus: 202 });
    expect(calls).not.toContain('stop begins');
    expect(control.url).toBe(`http://${HOST}:5000`);
  });

  it('finishes a call that had begun, and only leaves its answer out', async () => {
    const { control, calls } = createSlowControl();
    const handleRpc = createRpcHandler(new EventStore(0), SERVER_INFO, control);

    const started = handleRpc(controlCall(1, 'start_server', { port: 5000 }), undefined, 'stdio');
    await new Promise((resolve) => setTimeout(resolve, 5));
    await handleRpc(cancel(1), undefined, 'stdio');

    expect(await started).toEqual({ httpStatus: 202 });
    expect(calls).toEqual(['start 5000 begins', 'start 5000 ends']);
    expect(control.url).toBe(`http://${HOST}:5000`);
  });

  it('changes nothing for a cancellation that comes after the answer', async () => {
    const { control, calls } = createSlowControl();
    const handleRpc = createRpcHandler(new EventStore(0), SERVER_INFO, control);
    const started = await handleRpc(
      controlCall(1, 'start_server', { port: 5000 }),
      undefined,
      'stdio',
    );

    await handleRpc(cancel(1), undefined, 'stdio');
    const next = await handleRpc(controlCall(2, 'stop_server'), undefined, 'stdio');

    expect(structured(started)).toMatchObject({ url: `http://${HOST}:5000` });
    expect(structured(next)).toMatchObject({ running: false });
    expect(calls).toEqual(['start 5000 begins', 'start 5000 ends', 'stop begins', 'stop ends']);
  });

  it('does nothing when the connection that asked closed while it waited', async () => {
    const { control, calls } = createSlowControl();
    const handleRpc = createRpcHandler(new EventStore(0), SERVER_INFO, control);
    const connection = new AbortController();

    const first = handleRpc(controlCall(1, 'start_server', { port: 5000 }));
    const closed = handleRpc(controlCall(2, 'stop_server'), connection.signal);
    connection.abort();
    await first;

    expect(structured(await closed)).toBeUndefined();
    expect(calls).not.toContain('stop begins');
  });
});

describe('the server, asked over stdio to move and then told not to', () => {
  it('stays where it is when a port change was cancelled while it waited its turn', async () => {
    let answerHealth: (() => void) | undefined;
    const slowProgram = createServer((_request, response) => {
      answerHealth = () => response.end('{"name":"warehouse-preview"}');
    });
    await new Promise<void>((resolve) => slowProgram.listen(0, HOST, resolve));
    const occupied = (slowProgram.address() as AddressInfo).port;
    const free = await findFreePort();
    const input = new PassThrough();
    const output = new PassThrough();
    const server = await startServer(0, input, output);
    const answers = new Map<number, unknown>();
    output.on('data', (chunk) => {
      for (const line of String(chunk)
        .split('\n')
        .filter((text) => text !== '')) {
        const message = JSON.parse(line) as { id: number; result: unknown };
        answers.set(message.id, message.result);
      }
    });

    input.write(`${JSON.stringify(controlCall(1, 'start_server', { port: occupied }))}\n`);
    while (answerHealth === undefined) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    input.write(
      `${JSON.stringify(controlCall(2, 'start_server', { port: free }))}\n${JSON.stringify(cancel(2))}\n`,
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    answerHealth();
    while (!answers.has(1)) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(answers.has(2)).toBe(false);
    await expect(fetch(`http://${HOST}:${free}/health`)).rejects.toThrow();
    expect((await fetch(`http://${HOST}:${server.port}/health`)).status).toBe(200);
    slowProgram.closeAllConnections();
    await new Promise((resolve) => slowProgram.close(resolve));
  });
});
