// Starts the `rocket-state mcp` server built from this repository (`dist/cli.js`, which `pnpm
// build` writes) on a free port, and speaks MCP to it over stdio, exactly as a coding agent's
// client does. Everything it returns is what the server returned: nothing here invents or tidies
// a result.
//
//   const session = await startSession();            // session.port: give it to the app
//   const status = await session.call('status');     // a tool call: what it returned, parsed
//   session.say('The user clicks Add to cart');      // a note, kept with the calls
//   await session.settle(600);                       // let the app's reports reach the server
//   const record = session.end();                    // stops the server: the notes and calls
import { spawn } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const builtCommand = join(repoRoot, 'dist/cli.js');

// A capture is committed, so it holds no folder of the machine it was made on: a stack line of a
// test names its file under the repository, and a scratch folder is under the temp folder. The
// longest prefix is replaced first (the repository is under the home folder).
const machineFolders = [
  [repoRoot, '<repo>'],
  [realpathSync(tmpdir()), '<tmp>'],
  [tmpdir(), '<tmp>'],
  [homedir(), '~'],
];

/** The text with the repository's root, the temp folder and the home folder of this machine named, not written. */
export function withoutMachinePaths(text) {
  let result = text;
  for (const [folder, name] of machineFolders) result = result.split(folder).join(name);
  return result;
}

// What a folder of a machine looks like in a committed file, whichever machine wrote it: a home
// (macOS, Linux, Windows) or a temp folder. A GitHub-hosted runner's home (`/home/runner/`) is
// allowed: a record of a CI run names its folders, and they are no one's machine.
const MACHINE_PATH = /\/Users\/[^/\s"'<>]+|\/home\/(?!runner\/)[^/\s"'<>]+\/|\/private\/(?:tmp|var)\/|\/var\/folders\/|(?<![\w.~-])\/tmp\/|[A-Za-z]:\\Users\\/;

/** The first absolute path of a machine the text holds (this one's repository included), or undefined. */
export function machinePathIn(text) {
  if (text.includes(repoRoot)) return repoRoot;
  return MACHINE_PATH.exec(text)?.[0];
}

/** The newline-delimited JSON-RPC the server speaks on stdio, one answer per request id. */
function connect(server) {
  let buffer = '';
  const waiting = new Map();
  server.stdout.on('data', (chunk) => {
    buffer += chunk;
    let end = buffer.indexOf('\n');
    while (end >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 1);
      end = buffer.indexOf('\n');
      if (line.trim() === '') continue;
      const message = JSON.parse(line);
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    }
  });
  let nextId = 1;
  return {
    ask(method, params) {
      return new Promise((resolveAnswer) => {
        const id = nextId++;
        waiting.set(id, resolveAnswer);
        server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
      });
    },
    tell(method) {
      server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method })}\n`);
    },
  };
}

/** The port the server says it listens on, from what it writes to stderr as it starts. */
function portOf(server) {
  let errors = '';
  return new Promise((resolvePort, reject) => {
    server.stderr.on('data', (chunk) => {
      errors += chunk;
      const found = /127\.0\.0\.1:(\d+)/.exec(errors);
      if (found) resolvePort(Number(found[1]));
    });
    setTimeout(() => reject(new Error(`the server did not say its port: ${errors}`)), 10000);
  });
}

export async function startSession() {
  if (!existsSync(builtCommand)) {
    throw new Error('dist/cli.js is missing: run `pnpm build` first, so the server is this repository\'s');
  }
  const server = spawn(process.execPath, [builtCommand, 'mcp', '--port', '0'], { stdio: ['pipe', 'pipe', 'pipe'] });
  const port = await portOf(server);
  const rpc = connect(server);
  const hello = await rpc.ask('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'article-capture', version: '1' },
  });
  rpc.tell('notifications/initialized');
  const record = [];

  return {
    port,
    serverInfo: hello.result.serverInfo,
    /** Calls one tool. Returns what it returned, parsed, and keeps the call and its answer. */
    async call(tool, args = {}) {
      const answer = await rpc.ask('tools/call', { name: tool, arguments: args });
      const text = answer.result?.content?.[0]?.text ?? JSON.stringify(answer.error ?? answer);
      let result = text;
      try {
        result = JSON.parse(text);
      } catch {
        // A tool that answered in words: kept as the words
      }
      record.push({ kind: 'call', tool, args, result });
      return result;
    },
    say(note) {
      record.push({ kind: 'note', note });
    },
    settle(milliseconds = 600) {
      return new Promise((done) => setTimeout(done, milliseconds));
    },
    end() {
      server.kill();
      return record;
    },
  };
}
