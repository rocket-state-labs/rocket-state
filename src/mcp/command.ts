/**
 * `npx rocket-state mcp [--port 7717] [--host 127.0.0.1] [--no-stdio]`
 *
 * Starts the server an app reports to and a model reads from. Everything it needs
 * from outside (arguments, environment, streams) is handed in, so the tests can run
 * it without starting a process.
 */
import type { Readable, Writable } from 'node:stream';
import { EventStore } from './eventStore';
import {
  HEALTH_NAME,
  SHUTDOWN_HEADER,
  startHttpServer,
  type RunningHttpServer,
} from './httpServer';
import { createRpcHandler } from './protocol';
import type { ServerControl } from './serverControl';
import { serveStdio } from './stdio';
import {
  DEFAULT_AGENTS_FILE,
  DEFAULT_SKILLS_DIRECTORY,
  type SkillsCommandOptions,
} from './skillsCommand';
import { DEFAULT_MCP_HOST, DEFAULT_MCP_PORT, hostInUrl } from './wire';

/** Only this machine can reach the server unless `--host` says otherwise. */
export const DEFAULT_LISTEN_HOST = DEFAULT_MCP_HOST;

export const USAGE = `Usage: rocket-state <command> [options]

rocket-state mcp [options]
  Starts the Rocket State MCP server. The app reports to it with
    rocketStateReduxDevTools.enable({ mcp: { port } })
  or, when its state is in another library (Redux, Zustand, MobX, ...), with
    rocketStateMcp.enable({ port })      // from rocket-state/adapters
  and an MCP client (Claude, Codex, Cursor, ...) reads what it reported.

  --port <number>  Port to listen on (default ${DEFAULT_MCP_PORT}, or ROCKET_STATE_MCP_PORT)
  --host <name>    Address to listen on (default ${DEFAULT_LISTEN_HOST}, or ROCKET_STATE_MCP_HOST).
                   0.0.0.0 lets a phone on the same network report.
  --no-stdio       Do not speak MCP on standard input and output, only over HTTP
  --allow-origin <origin>
                   Also accept reports from a page of this origin (https://app.example.com).
                   Pages served from this machine or the private network need no flag.

  MCP over HTTP is served at http://<host>:<port>/mcp.

rocket-state skills [options]
  Adds two skills to this project that teach a coding agent the library and its MCP
  server, then offers a section for AGENTS.md that tells every agent to use them.

  --dir <folder>          Where the skills go (default ${DEFAULT_SKILLS_DIRECTORY})
  --agents-file <file>    The file the section is offered for (default ${DEFAULT_AGENTS_FILE})
  --yes                   Add the section without asking
  --no-agents             Do not add the section, and do not ask

--help     Show this text
--version  Show the version`;

export interface McpCommandOptions {
  port: number;
  host: string;
  usesStdio: boolean;
  /** Origins whose pages may report besides the local ones. */
  allowedOrigins?: ReadonlyArray<string>;
}

export type ParsedCommand =
  | { kind: 'mcp'; options: McpCommandOptions }
  | { kind: 'skills'; options: SkillsCommandOptions }
  | { kind: 'help' }
  | { kind: 'version' }
  | { kind: 'error'; message: string };

function readPort(text: string): number | undefined {
  const port = Number(text);
  return Number.isInteger(port) && port >= 0 && port <= 65535 ? port : undefined;
}

function parseSkillsCommand(commandArguments: ReadonlyArray<string>): ParsedCommand {
  const options: SkillsCommandOptions = {
    directory: DEFAULT_SKILLS_DIRECTORY,
    agentsFile: DEFAULT_AGENTS_FILE,
    agentsSection: 'ask',
  };
  for (let index = 1; index < commandArguments.length; index += 1) {
    const flag = commandArguments[index];
    const value = commandArguments[index + 1];
    if (flag === '--yes' || flag === '-y') {
      options.agentsSection = 'add';
    } else if (flag === '--no-agents') {
      options.agentsSection = 'skip';
    } else if ((flag === '--dir' || flag === '--agents-file') && isOptionValue(value)) {
      index += 1;
      if (flag === '--dir') {
        options.directory = value;
      } else {
        options.agentsFile = value;
      }
    } else {
      return { kind: 'error', message: `Unknown or incomplete option: ${flag}` };
    }
  }
  return { kind: 'skills', options };
}

/** `--port=7717` is `--port 7717`. */
function splitFlagsWithValues(commandArguments: ReadonlyArray<string>): string[] {
  return commandArguments.flatMap((argument) => {
    const equalsAt = argument.indexOf('=');
    return argument.startsWith('--') && equalsAt > 0
      ? [argument.slice(0, equalsAt), argument.slice(equalsAt + 1)]
      : [argument];
  });
}

const FLAGS_WITH_A_VALUE = ['--port', '--host', '--allow-origin'];

/**
 * `true` for what follows an option that takes a value, when it is one. The next
 * option is not: `--dir --yes` has left the folder out.
 */
function isOptionValue(argument: string | undefined): argument is string {
  // (`-1` is a value, and a wrong one for a port, which is said where it is read)
  return argument !== undefined && !argument.startsWith('--') && argument !== '-y';
}

/** A flag wins over the environment, the environment over the default. */
export function parseCommand(
  givenArguments: ReadonlyArray<string>,
  environment: Readonly<Record<string, string | undefined>>,
  isInputATerminal: boolean,
): ParsedCommand {
  const commandArguments = splitFlagsWithValues(givenArguments);
  const hasNothingToRun = commandArguments.length === 0 || commandArguments[0] === 'help';
  if (hasNothingToRun || commandArguments.includes('--help') || commandArguments.includes('-h')) {
    return { kind: 'help' };
  }
  if (commandArguments.includes('--version') || commandArguments.includes('-v')) {
    return { kind: 'version' };
  }
  if (commandArguments[0] === 'skills') {
    return parseSkillsCommand(commandArguments);
  }
  if (commandArguments[0] !== 'mcp') {
    return {
      kind: 'error',
      message: `Unknown command: "${commandArguments[0]}". The commands are "mcp" and "skills".`,
    };
  }
  const allowedOrigins: string[] = [];
  let portText = environment.ROCKET_STATE_MCP_PORT ?? String(DEFAULT_MCP_PORT);
  let host = environment.ROCKET_STATE_MCP_HOST ?? DEFAULT_LISTEN_HOST;
  // A client that starts the server speaks on its input; a person in a terminal does not
  let usesStdio = !isInputATerminal;
  for (let index = 1; index < commandArguments.length; index += 1) {
    const flag = commandArguments[index];
    if (flag === '--no-stdio') {
      usesStdio = false;
    } else if (FLAGS_WITH_A_VALUE.includes(flag) && isOptionValue(commandArguments[index + 1])) {
      index += 1;
      if (flag === '--port') {
        portText = commandArguments[index];
      } else if (flag === '--host') {
        host = commandArguments[index];
      } else {
        allowedOrigins.push(commandArguments[index]);
      }
    } else {
      return { kind: 'error', message: `Unknown or incomplete option: ${flag}` };
    }
  }
  const port = readPort(portText);
  if (port === undefined) {
    return { kind: 'error', message: `Not a port number: ${portText}` };
  }
  // (Node listens on `::1`; an address writes it `[::1]`. Either is taken.)
  const listenHost = host.replace(/^\[|\]$/g, '');
  return { kind: 'mcp', options: { port, host: listenHost, usesStdio, allowedOrigins } };
}

export interface CommandStreams {
  input: Readable;
  output: Writable;
  /** Where the server says what it is doing. Never the output: that carries the protocol. */
  log: (line: string) => void;
}

export interface RunningMcpServer {
  port: number;
  store: EventStore;
  /** Resolves when the server has stopped by itself: its client left, or a server started since took over. */
  stopped: Promise<void>;
  stop(): Promise<void>;
}

/**
 * Asks the Rocket State MCP server that holds the port to give it up. Resolves with
 * `false` when whatever holds the port is something else, and is then left alone.
 */
async function askOlderServerToStop(host: string, port: number): Promise<boolean> {
  const origin = `http://${hostInUrl(host)}:${port}`;
  try {
    // A program that takes the connection and never answers must not keep this command
    // waiting without a word: after the limit it is "something else", and is said to be
    const health = (await (
      await fetch(`${origin}/health`, { signal: AbortSignal.timeout(HEALTH_ANSWERS_WITHIN_MS) })
    ).json()) as { name?: unknown };
    if (health.name !== HEALTH_NAME) {
      return false;
    }
    await fetch(`${origin}/shutdown`, {
      method: 'POST',
      headers: { [SHUTDOWN_HEADER]: 'shutdown' },
    });
    return true;
  } catch {
    return false;
  }
}

/** A server of ours answers `/health` at once. */
const HEALTH_ANSWERS_WITHIN_MS = 1000;

const wait = (milliseconds: number): Promise<void> =>
  new Promise((resolveWait) => setTimeout(resolveWait, milliseconds));

/**
 * `stop_server` may have arrived over HTTP, on the very listener it closes. The
 * listener is closed this long after the call, so that its reply has left first.
 */
const REPLY_LEAVES_WITHIN_MS = 40;

export async function startMcpServer(
  options: McpCommandOptions,
  version: string,
  streams: CommandStreams,
): Promise<RunningMcpServer> {
  const store = new EventStore();
  let reportStopped: () => void = () => {};
  const stopped = new Promise<void>((resolveStopped) => {
    reportStopped = resolveStopped;
  });
  let httpServer: RunningHttpServer | undefined;
  /** A listener that `stop_server` is still closing; the next `start_server` waits for it. */
  let listenerClosing: Promise<void> = Promise.resolve();
  let listeningPort = options.port;

  const stop = async (): Promise<void> => {
    const listener = httpServer;
    httpServer = undefined;
    await listenerClosing;
    await listener?.close();
    reportStopped();
  };

  /**
   * Starts listening on `port`, taking it over from a server of ours that holds it. The one
   * started last wins, whatever either one's version: it is the one the client just started.
   */
  const listen = async (port: number): Promise<RunningHttpServer> => {
    const open = (): Promise<RunningHttpServer> =>
      startHttpServer({
        host: options.host,
        port,
        store,
        handleRpc,
        version,
        allowedOrigins: options.allowedOrigins,
        onShutdownRequest: () => {
          streams.log('A Rocket State MCP server started since asked for the port: stopping.');
          void stop();
        },
        onRefusedOrigin: (origin) => {
          streams.log(
            `Refused reports from ${origin}: it is not a page served from this machine or network. ` +
              `If it is your app, start the server with --allow-origin ${origin}`,
          );
        },
      });
    try {
      return await open();
    } catch (error) {
      const isPortTaken = (error as NodeJS.ErrnoException).code === 'EADDRINUSE';
      if (!isPortTaken || !(await askOlderServerToStop(options.host, port))) {
        const reason = isPortTaken
          ? `Port ${port} is in use by another program. Choose another (--port, or the "port" of start_server), and give the app the same one: enable({ mcp: { port } }).`
          : (error as Error).message;
        throw new Error(
          `Rocket State MCP: cannot listen on ${hostInUrl(options.host)}:${port}. ${reason}`,
        );
      }
      // A server of ours started earlier (a client that restarted leaves one behind) is closing
      await wait(150);
      const listener = await open();
      streams.log('Took the port over from a Rocket State MCP server started earlier.');
      return listener;
    }
  };

  const control: ServerControl = {
    get url() {
      return httpServer === undefined
        ? undefined
        : `http://${hostInUrl(options.host)}:${httpServer.port}`;
    },
    async start(port) {
      await listenerClosing;
      const wantedPort = port ?? listeningPort;
      if (httpServer !== undefined && httpServer.port === wantedPort) {
        return;
      }
      // Moving to another port: the new one is opened first, so a port that cannot be had costs nothing
      const listener = await listen(wantedPort);
      const previous = httpServer;
      httpServer = listener;
      listeningPort = listener.port;
      streams.log(
        `Listening on http://${hostInUrl(options.host)}:${listener.port} (start_server).`,
      );
      if (previous !== undefined) {
        listenerClosing = wait(REPLY_LEAVES_WITHIN_MS).then(() => previous.close());
      }
    },
    async stop() {
      const listener = httpServer;
      if (listener === undefined) {
        return;
      }
      httpServer = undefined;
      streams.log(
        `No longer listening on http://${hostInUrl(options.host)}:${listener.port} (stop_server).`,
      );
      listenerClosing = wait(REPLY_LEAVES_WITHIN_MS).then(() => listener.close());
      if (!options.usesStdio) {
        // Nothing could reach this server to start it again: it has stopped for good
        void listenerClosing.then(reportStopped);
      }
    },
  };
  const handleRpc = createRpcHandler(store, { name: 'rocket-state', version }, control);

  httpServer = await listen(options.port);
  listeningPort = httpServer.port;
  const startedOnPort = httpServer.port;

  streams.log(
    `Rocket State MCP ${version}: listening on http://${hostInUrl(options.host)}:${startedOnPort} ` +
      `(the app reports to /events, MCP over HTTP is at /mcp${options.usesStdio ? ', MCP over stdio is on' : ''})`,
  );
  if (options.usesStdio) {
    void serveStdio(streams.input, streams.output, handleRpc).ended.then(({ hadMessages }) => {
      // A client that leaves closes the input. Input that was never a client's (closed
      // from the start, as under some process managers) is no reason to stop.
      if (hadMessages) {
        void stop();
      }
    });
  }
  return { port: startedOnPort, store, stopped, stop };
}
