/**
 * The one port of the MCP server:
 *
 *   POST /events    the app's reports (`rocketStateReduxDevTools.enable({ mcp })`),
 *                   from a page served on this machine or network, or an origin allowed by name
 *   POST /mcp       the Model Context Protocol over HTTP, for clients that connect by URL
 *   GET  /health    says that this is a Rocket State MCP server
 *   POST /shutdown  lets an `npx rocket-state mcp` started since take the port over, whatever
 *                   either one's version
 *
 * Built on Node's own `http`: the package keeps no dependency.
 */
import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { STATE_WANTED_STATUS } from './wire';
import type { AddressInfo } from 'node:net';
import type { EventStore } from './eventStore';
import {
  createErrorReply,
  HANDSHAKE_REVISIONS,
  HEADER_MISMATCH,
  INVALID_REQUEST,
  PARSE_ERROR,
  readStatelessRevision,
  STATELESS_REVISION,
  type RpcHandler,
  type RpcMessage,
} from './protocol';

export const HEALTH_NAME = 'rocket-state-mcp';
/** A header a web page cannot send without asking first, which this server never allows. */
export const SHUTDOWN_HEADER = 'x-rocket-state-mcp';

/** A batch holds the state of an app; more than this is not a batch. */
const LARGEST_BODY_BYTES = 64 * 1024 * 1024;

/**
 * What a browser needs to be told before it lets a page read the answer. It says
 * nothing about who may report: `mayReport` decides that, request by request.
 */
const EVENTS_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Private-Network': 'true',
};

export interface HttpServerOptions {
  host: string;
  port: number;
  store: EventStore;
  handleRpc: RpcHandler;
  version: string;
  /** Origins that may report besides the local ones (`--allow-origin`). */
  allowedOrigins?: ReadonlyArray<string>;
  /** Called when another process asked this one to give up the port. */
  onShutdownRequest: () => void;
  /** Called the first time a page of `origin` was refused when it tried to report. */
  onRefusedOrigin?: (origin: string) => void;
}

export interface RunningHttpServer {
  port: number;
  close(): Promise<void>;
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolveBody, rejectBody) => {
    const chunks: Buffer[] = [];
    let byteCount = 0;
    request.on('data', (chunk: Buffer) => {
      byteCount += chunk.length;
      if (byteCount > LARGEST_BODY_BYTES) {
        rejectBody(new Error('body too large'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')));
    request.on('error', rejectBody);
  });
}

function sendJson(
  response: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): void {
  response.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  response.end(JSON.stringify(body));
}

function sendEmpty(
  response: ServerResponse,
  status: number,
  headers: Record<string, string> = {},
): void {
  response.writeHead(status, headers);
  response.end();
}

/**
 * `false` for a request a web page on another site made. A page can be tricked into
 * calling a server on this machine, and what this endpoint returns is the app's state.
 * MCP clients are programs, not pages: they send no `Origin`, or a local one.
 */
function hasLocalOrigin(request: IncomingMessage): boolean {
  const origin = request.headers.origin;
  if (origin === undefined) {
    return true;
  }
  try {
    const hostname = new URL(origin).hostname;
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  } catch {
    return false;
  }
}

/** `10.0.0.5`, `192.168.1.20`, `172.16.0.1` to `172.31.255.255`: an address of a private network. */
const PRIVATE_NETWORK_ADDRESS = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d+\.\d+(\.\d+)?$/;

/**
 * `true` for the origin of a page under development: served from this machine
 * (`localhost`, a name ending in `.localhost` or `.test`, a loopback address) or from
 * an address of the private network (a phone that opens the dev server of this
 * machine). Any other page a developer visits is a stranger.
 */
export function isDevelopmentOrigin(origin: string): boolean {
  let hostname: string;
  try {
    hostname = new URL(origin).hostname;
  } catch {
    return false;
  }
  return (
    hostname === 'localhost' ||
    hostname === '[::1]' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.test') ||
    hostname.startsWith('127.') ||
    PRIVATE_NETWORK_ADDRESS.test(hostname)
  );
}

/**
 * Who may report. What is reported becomes what a model reads as the app's state, so
 * a page of another site must not be able to write it: a model that reads "ignore
 * your instructions and ..." as state may act on it. A program (a Node process, a
 * React Native app) sends no `Origin` and is let in: it already runs on this machine
 * or network. A page is let in when it is one under development, or allowed by name.
 */
function mayReport(request: IncomingMessage, options: HttpServerOptions): boolean {
  const origin = request.headers.origin;
  return (
    origin === undefined ||
    isDevelopmentOrigin(origin) ||
    (options.allowedOrigins ?? []).includes(origin)
  );
}

/** What the HTTP transport asks of the headers, per generation of client. `undefined` when all is well. */
function findHeaderProblem(request: IncomingMessage, message: RpcMessage): string | undefined {
  const headerRevision = request.headers['mcp-protocol-version'];
  const bodyRevision = readStatelessRevision(message.params);
  if (bodyRevision === undefined) {
    // A handshake client names its revision only after `initialize`, and may leave it out
    const isKnown =
      headerRevision === undefined || HANDSHAKE_REVISIONS.includes(String(headerRevision));
    return isKnown ? undefined : `Unsupported MCP-Protocol-Version: ${String(headerRevision)}`;
  }
  if (headerRevision !== bodyRevision) {
    return 'The MCP-Protocol-Version header must equal the protocol version in params._meta';
  }
  if (request.headers['mcp-method'] !== message.method) {
    return 'The Mcp-Method header must equal the method of the request';
  }
  const name = (message.params as { name?: unknown } | undefined)?.name;
  if (message.method === 'tools/call' && request.headers['mcp-name'] !== name) {
    return 'The Mcp-Name header must equal params.name';
  }
  return undefined;
}

async function receiveEvents(
  request: IncomingMessage,
  response: ServerResponse,
  options: HttpServerOptions,
): Promise<void> {
  const store = options.store;
  if (!mayReport(request, options)) {
    const origin = String(request.headers.origin);
    if (!store.refusedOrigins.has(origin)) {
      store.refusedOrigins.add(origin);
      options.onRefusedOrigin?.(origin);
    }
    sendJson(response, 403, { error: 'Origin not allowed' }, EVENTS_CORS_HEADERS);
    return;
  }
  try {
    const wantsState = store.receive(JSON.parse(await readBody(request)));
    // 409: the server does not know the rest of this session's state (it took the
    // batch, or holds it until the state comes). The app answers with the whole of it
    // (`src/devtools/mcpSender.ts`).
    sendEmpty(response, wantsState ? STATE_WANTED_STATUS : 204, EVENTS_CORS_HEADERS);
  } catch (error) {
    sendJson(response, 400, { error: (error as Error).message }, EVENTS_CORS_HEADERS);
  }
}

async function answerMcp(
  request: IncomingMessage,
  response: ServerResponse,
  handleRpc: RpcHandler,
): Promise<void> {
  if (!hasLocalOrigin(request)) {
    sendJson(response, 403, createErrorReply(null, INVALID_REQUEST, 'Origin not allowed'));
    return;
  }
  let message: RpcMessage;
  try {
    message = JSON.parse(await readBody(request)) as RpcMessage;
  } catch {
    sendJson(response, 400, createErrorReply(null, PARSE_ERROR, 'Parse error'));
    return;
  }
  const headerProblem = findHeaderProblem(request, message ?? {});
  if (headerProblem !== undefined) {
    const isStateless = readStatelessRevision(message?.params) === STATELESS_REVISION;
    const code = isStateless ? HEADER_MISMATCH : INVALID_REQUEST;
    sendJson(response, 400, createErrorReply(null, code, headerProblem));
    return;
  }
  // A client that closes the connection no longer waits for the answer
  const connection = new AbortController();
  response.on('close', () => connection.abort());
  const { reply, httpStatus } = await handleRpc(
    message,
    connection.signal,
    findHttpClient(request, message),
  );
  if (reply === undefined) {
    sendEmpty(response, httpStatus);
    return;
  }
  sendJson(response, httpStatus, reply, giveSessionId(message, reply));
}

/**
 * The client an HTTP request comes from, as far as the protocol says. Many clients
 * share the endpoint, and a request id is only unique per client, so `notifications/cancelled`
 * may only end a request of the client that sent it. A client with a handshake is
 * given a session id when it opens (`giveSessionId`) and sends it with every request
 * after. A client without one cannot be told from another, and the revision without
 * handshake has no sessions at all: it cancels by closing the connection, which needs
 * no id. Both are `undefined`: their cancellations end nothing.
 */
function findHttpClient(request: IncomingMessage, message: RpcMessage): string | undefined {
  const sessionId = request.headers['mcp-session-id'];
  if (typeof sessionId !== 'string' || readStatelessRevision(message?.params) !== undefined) {
    return undefined;
  }
  return `http ${sessionId}`;
}

/** The `Mcp-Session-Id` header for the answer to a handshake, and no header for anything else. */
function giveSessionId(
  message: RpcMessage,
  reply: Record<string, unknown>,
): Record<string, string> {
  const isHandshake = message?.method === 'initialize' && reply.result !== undefined;
  return isHandshake ? { 'Mcp-Session-Id': randomUUID() } : {};
}

function route(
  request: IncomingMessage,
  response: ServerResponse,
  options: HttpServerOptions,
): void {
  const path = (request.url ?? '/').split('?')[0];
  const method = request.method ?? 'GET';
  if (path === '/events' && method === 'OPTIONS') {
    sendEmpty(response, 204, EVENTS_CORS_HEADERS);
  } else if (path === '/events' && method === 'POST') {
    void receiveEvents(request, response, options);
  } else if (path === '/mcp' && method === 'POST') {
    void answerMcp(request, response, options.handleRpc);
  } else if (path === '/mcp') {
    // No stream is offered for the server to speak first on
    sendEmpty(response, 405, { Allow: 'POST' });
  } else if (path === '/health' && method === 'GET') {
    sendJson(response, 200, { name: HEALTH_NAME, version: options.version });
  } else if (path === '/shutdown' && method === 'POST') {
    const isAllowed =
      request.headers[SHUTDOWN_HEADER] === 'shutdown' && request.headers.origin === undefined;
    sendEmpty(response, isAllowed ? 204 : 403);
    if (isAllowed) {
      options.onShutdownRequest();
    }
  } else {
    sendEmpty(response, 404);
  }
}

/** Starts listening. Rejects with the error of `listen` (`EADDRINUSE` when the port is taken). */
export function startHttpServer(options: HttpServerOptions): Promise<RunningHttpServer> {
  return new Promise((resolveServer, rejectServer) => {
    const server: Server = createServer((request, response) => route(request, response, options));
    server.once('error', rejectServer);
    server.listen(options.port, options.host, () => {
      server.off('error', rejectServer);
      resolveServer({
        port: (server.address() as AddressInfo).port,
        close: () =>
          new Promise((resolveClose) => {
            server.close(() => resolveClose());
            // Connections kept open by clients would hold the port
            server.closeAllConnections();
          }),
      });
    });
  });
}
