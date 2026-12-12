// Run by `pnpm test:dist`. Starts the built command (`dist/cli.js mcp`) as an MCP client
// would, has the built library report to it, and reads the report back over standard
// input and output. The library's files have their internal property names shortened
// and the command's have not, so this is also the proof that nothing they send each
// other went through that shortening.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const repositoryFolder = resolve(import.meta.dirname, '../..');
const fromDist = (path) => import(pathToFileURL(resolve(repositoryFolder, 'dist', path)).href);
// The version is handed on whole, a pre-release's `-alpha.3` included
const packageVersion = JSON.parse(readFileSync(resolve(repositoryFolder, 'package.json'), 'utf8')).version;
assert.equal(
  execFileSync(process.execPath, [resolve(repositoryFolder, 'dist/cli.js'), '--version'], { encoding: 'utf8' }),
  `${packageVersion}\n`,
  'rocket-state --version prints the version of package.json',
);

const server = spawn(process.execPath, [resolve(repositoryFolder, 'dist/cli.js'), 'mcp', '--port', '0'], {
  stdio: ['pipe', 'pipe', 'pipe'],
});
const exited = new Promise((resolveExit) => server.on('exit', resolveExit));

/** The next line of a stream, parsed with `read`. */
function createLineReader(stream) {
  const lines = createInterface({ input: stream })[Symbol.asyncIterator]();
  return async (read) => read((await lines.next()).value);
}
const readLogLine = createLineReader(server.stderr);
const readReply = createLineReader(server.stdout);

async function request(id, method, params) {
  server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  const reply = await readReply(JSON.parse);
  assert.equal(reply.id, id, `the reply to request ${id}`);
  return reply.result;
}

try {
  // The server says on standard error where it listens; the port was left to it
  const port = await readLogLine((line) => Number(/listening on http:\/\/127\.0\.0\.1:(\d+)/.exec(line)?.[1]));
  assert.ok(port > 0, 'the command says which port it listens on');

  const initialized = await request(1, 'initialize', { protocolVersion: '2025-11-25', capabilities: {} });
  assert.equal(initialized.protocolVersion, '2025-11-25');
  assert.equal(initialized.serverInfo.name, 'rocket-state');
  assert.equal(initialized.serverInfo.version, packageVersion, 'the version of package.json');
  server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);

  const { tools } = await request(2, 'tools/list');
  assert.deepEqual(
    tools.map((tool) => tool.name),
    [
      'status',
      'start_server',
      'stop_server',
      'get_state',
      'find_in_state',
      'list_events',
      'get_event',
      'wait_for_event',
    ],
  );
  assert.equal(
    tools.find((tool) => tool.name === 'get_state')._meta['anthropic/maxResultSizeChars'],
    60000,
    'a tool that takes "maxChars" declares its largest result, so that Claude Code shows it in line',
  );

  // The built library reports to the built command
  const { pod, origin } = await fromDist('index.js');
  const { broadcast, rocketStateReduxDevTools } = await fromDist('devtools/index.js');
  rocketStateReduxDevTools.enable({ name: 'Built app', mcp: { port, host: '127.0.0.1' } });
  const cart$ = pod({ items: 0 }, { identify: 'Cart' });
  cart$.items.set(3, origin('AddButton'));

  const waited = await request(3, 'tools/call', {
    name: 'wait_for_event',
    arguments: { since: '0-0', timeoutMs: 10000 },
  });
  assert.equal(waited.structuredContent.timedOut, false, 'the report of the built library arrived');
  // (A server numbers its events from a number of its own: the first one ends in 001)
  assert.equal(waited.structuredContent.events[0].id % 1000, 1);
  assert.deepEqual(waited.structuredContent.events, [
    {
      id: waited.structuredContent.events[0].id,
      msSinceSessionStart: waited.structuredContent.events[0].msSinceSessionStart,
      type: 'pod/Cart',
      origin: 'AddButton',
      changed: ['Cart'],
    },
  ]);
  const state = await request(4, 'tools/call', { name: 'get_state', arguments: {} });
  assert.deepEqual(state.structuredContent.state, { Cart: { items: 3 } });
  const status = await request(5, 'tools/call', { name: 'status', arguments: {} });
  assert.equal(status.structuredContent.app, 'Built app');

  // A broadcast of the built library is an event of the built command, and no state
  broadcast('checkout started', { cartId: 'c1' }, origin('CheckoutButton'));
  const broadcasts = await request(6, 'tools/call', {
    name: 'wait_for_event',
    arguments: { since: state.structuredContent.cursor, timeoutMs: 10000 },
  });
  const listed = await request(7, 'tools/call', {
    name: 'list_events',
    arguments: { since: state.structuredContent.cursor },
  });
  assert.deepEqual(listed.structuredContent.events, broadcasts.structuredContent.events);
  const [broadcastEvent] = listed.structuredContent.events;
  assert.deepEqual(listed.structuredContent.events, [
    {
      id: broadcastEvent.id,
      msSinceSessionStart: broadcastEvent.msSinceSessionStart,
      type: 'broadcast/checkout started',
      origin: 'CheckoutButton',
      action: { cartId: 'c1' },
    },
  ]);
  const afterBroadcast = await request(8, 'tools/call', { name: 'get_state', arguments: {} });
  assert.deepEqual(afterBroadcast.structuredContent.state, { Cart: { items: 3 } });
  rocketStateReduxDevTools.disable();

  // A client that leaves closes the input, and the command exits by itself
  server.stdin.end();
  assert.equal(await exited, 0, 'the command exits with 0 when its client leaves');
  console.log(
    `dist: the built command speaks MCP over stdio on a port of its own (${port}) and shows what the built library reports, broadcasts included`,
  );
} finally {
  server.kill();
}
