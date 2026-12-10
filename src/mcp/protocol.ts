/**
 * The Model Context Protocol, as much of it as a server with tools and nothing else
 * needs, written by hand so that the package keeps no dependency.
 *
 * Two generations of clients exist, and both are answered:
 *  - up to revision 2025-11-25 a client opens with an `initialize` request and then
 *    calls methods without further ado ("handshake" clients);
 *  - from revision 2026-07-28 there is no handshake: every request says which
 *    revision it speaks in `params._meta`, and `server/discover` describes the server.
 * Which one a request belongs to is read from the request itself, as the
 * specification tells a server that supports both to do.
 */
import type { EventStore } from './eventStore';
import type { ServerControl } from './serverControl';
import { SERVER_INSTRUCTIONS, TOOL_DEFINITIONS } from './toolDefinitions';
import { callTool, ToolInputError } from './tools';

export const STATELESS_REVISION = '2026-07-28';
/** The revisions with a handshake, newest first. */
export const HANDSHAKE_REVISIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const PROTOCOL_VERSION_KEY = 'io.modelcontextprotocol/protocolVersion';
const CLIENT_CAPABILITIES_KEY = 'io.modelcontextprotocol/clientCapabilities';
const SERVER_INFO_KEY = 'io.modelcontextprotocol/serverInfo';

export const PARSE_ERROR = -32700;
export const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;
const INTERNAL_ERROR = -32603;
export const HEADER_MISMATCH = -32020;
const UNSUPPORTED_PROTOCOL_VERSION = -32022;

/** The tools never change while the server runs, so a client may keep the list this long. */
const TOOL_LIST_TTL_MS = 3_600_000;

type RpcId = string | number | null;
type RpcParams = Record<string, unknown>;

export interface RpcMessage {
  jsonrpc?: unknown;
  id?: unknown;
  method?: unknown;
  params?: unknown;
}

/** What to send back, and the HTTP status to send it with. Without `reply` nothing is sent back. */
export interface RpcOutcome {
  reply?: Record<string, unknown>;
  httpStatus: number;
}

export interface ServerInfo {
  name: string;
  version: string;
}

/**
 * Answers one message. `signal` says the caller stopped waiting (a closed connection).
 * `client` names the connection the message came over (`stdio`, or the session an HTTP
 * client was given): a request id is only unique per client, so a cancellation ends
 * a request of the same client only. A message whose client cannot be told apart
 * (`undefined`) cannot cancel anything, and none of its requests can be cancelled.
 */
export type RpcHandler = (
  message: unknown,
  signal?: AbortSignal,
  client?: string,
) => Promise<RpcOutcome>;

/** The two tools that change whether the server listens: they run one after the other. */
const CONTROL_TOOLS = new Set(['start_server', 'stop_server']);

export function createErrorReply(
  id: RpcId,
  code: number,
  message: string,
  data?: unknown,
): Record<string, unknown> {
  const error = data === undefined ? { code, message } : { code, message, data };
  return { jsonrpc: '2.0', id, error };
}

/** The revision a request without handshake says it speaks, or `undefined` for a handshake client. */
export function readStatelessRevision(params: unknown): unknown {
  const meta = (params as { _meta?: Record<string, unknown> } | undefined)?._meta;
  return meta?.[PROTOCOL_VERSION_KEY];
}

/** A tool's result in the form `tools/call` returns it: as text for the model, and as it is. */
function createToolReply(result: Record<string, unknown>): Record<string, unknown> {
  return {
    content: [{ type: 'text', text: JSON.stringify(result, null, 1) }],
    structuredContent: result,
    isError: false,
  };
}

/**
 * Makes the function that answers one JSON-RPC message, whichever transport brought it.
 * A request cancelled by `notifications/cancelled` of its own client is given up as one
 * whose connection closed, and gets no reply. `control` is the server that the handler
 * answers for, which two of the tools start and stop.
 */
export function createRpcHandler(
  store: EventStore,
  serverInfo: ServerInfo,
  control?: ServerControl,
): RpcHandler {
  /**
   * Requests being answered, by client and then by id, so that `notifications/cancelled`
   * can stop one. Two clients may both be waiting on a request with the id 1.
   */
  const requestsInFlight = new Map<string, Map<RpcId, AbortController>>();
  /**
   * The `start_server` or `stop_server` call before this one. Each waits for it, so
   * that two calls sent at once are answered as if the second came after the first:
   * the second finds the server already listening there (or already stopped), and
   * never tries to take the port over from the listener the first has just opened.
   */
  let lastControlCall: Promise<unknown> = Promise.resolve();

  async function runTool(params: RpcParams, signal: AbortSignal): Promise<unknown> {
    const toolArguments = (params.arguments ?? {}) as Record<string, unknown>;
    return createToolReply(
      await callTool(store, String(params.name), toolArguments, signal, control),
    );
  }

  async function callNamedTool(params: RpcParams, signal: AbortSignal): Promise<unknown> {
    try {
      if (!CONTROL_TOOLS.has(String(params.name))) {
        return await runTool(params, signal);
      }
      const call = lastControlCall.then(() => {
        // Given up before its turn came (cancelled, or its connection closed): it does
        // none of its work, and the next call finds the server as the one before left it.
        // One that has begun finishes, since half a start or stop is worse than either
        if (signal.aborted) {
          throw new ToolInputError('This call was given up before its turn came: nothing was done');
        }
        return runTool(params, signal);
      });
      // (A call that failed does not keep the next one from running)
      lastControlCall = call.catch(() => undefined);
      return await call;
    } catch (error) {
      if (error instanceof ToolInputError) {
        // The model can put this right, so it is a result the model reads, not a protocol error
        return { content: [{ type: 'text', text: error.message }], isError: true };
      }
      throw error;
    }
  }

  function answerMethod(method: string, params: RpcParams, signal: AbortSignal): unknown {
    switch (method) {
      case 'initialize': {
        const requested = params.protocolVersion;
        const isSupported = HANDSHAKE_REVISIONS.includes(requested as string);
        return {
          protocolVersion: isSupported ? requested : HANDSHAKE_REVISIONS[0],
          capabilities: { tools: {} },
          serverInfo,
          instructions: SERVER_INSTRUCTIONS,
        };
      }
      case 'ping':
        return {};
      case 'server/discover':
        return {
          supportedVersions: [STATELESS_REVISION],
          capabilities: { tools: {} },
          _meta: { [SERVER_INFO_KEY]: serverInfo },
          instructions: SERVER_INSTRUCTIONS,
          ttlMs: TOOL_LIST_TTL_MS,
          cacheScope: 'public',
        };
      case 'tools/list':
        return { tools: TOOL_DEFINITIONS, ttlMs: TOOL_LIST_TTL_MS, cacheScope: 'public' };
      case 'tools/call':
        return callNamedTool(params, signal);
      default:
        return undefined;
    }
  }

  async function answerRequest(
    id: RpcId,
    method: string,
    params: RpcParams,
    controller: AbortController,
  ): Promise<RpcOutcome> {
    const revision = readStatelessRevision(params);
    const isStateless = revision !== undefined;
    if (isStateless && revision !== STATELESS_REVISION) {
      const data = { supported: [STATELESS_REVISION], requested: revision };
      return {
        reply: createErrorReply(
          id,
          UNSUPPORTED_PROTOCOL_VERSION,
          'Unsupported protocol version',
          data,
        ),
        httpStatus: 400,
      };
    }
    const meta = params._meta as Record<string, unknown> | undefined;
    if (isStateless && typeof meta?.[CLIENT_CAPABILITIES_KEY] !== 'object') {
      const message = `params._meta["${CLIENT_CAPABILITIES_KEY}"] is required`;
      return { reply: createErrorReply(id, INVALID_PARAMS, message), httpStatus: 400 };
    }

    try {
      const result = await answerMethod(method, params, controller.signal);
      if (controller.signal.reason === 'cancelled') {
        // The client said it no longer wants the answer
        return { httpStatus: 202 };
      }
      if (result === undefined) {
        return {
          reply: createErrorReply(id, METHOD_NOT_FOUND, `Method not found: ${method}`),
          httpStatus: isStateless ? 404 : 200,
        };
      }
      // (`resultType` is new with the revision without handshake)
      const completeResult = isStateless ? { resultType: 'complete', ...result } : result;
      return { reply: { jsonrpc: '2.0', id, result: completeResult }, httpStatus: 200 };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const isUnknownTool = message.startsWith('Unknown tool');
      return {
        reply: createErrorReply(id, isUnknownTool ? INVALID_PARAMS : INTERNAL_ERROR, message),
        httpStatus: 200,
      };
    }
  }

  /** Notes a request of `client` as being answered; the function returned forgets it again. */
  function noteInFlight(client: string, id: RpcId, controller: AbortController): () => void {
    let ofClient = requestsInFlight.get(client);
    if (ofClient === undefined) {
      ofClient = new Map();
      requestsInFlight.set(client, ofClient);
    }
    ofClient.set(id, controller);
    return () => {
      // (A client that sent the same id again while this one was answered has its own entry)
      if (ofClient.get(id) === controller) {
        ofClient.delete(id);
      }
      if (ofClient.size === 0) {
        requestsInFlight.delete(client);
      }
    };
  }

  return async (message, signal, client) => {
    const { jsonrpc, id, method, params } = (message ?? {}) as RpcMessage;
    if (jsonrpc !== '2.0' || typeof method !== 'string') {
      const reply = createErrorReply(null, INVALID_REQUEST, 'Not a JSON-RPC 2.0 request');
      return { reply, httpStatus: 400 };
    }
    const methodParams = (typeof params === 'object' && params !== null ? params : {}) as RpcParams;
    if (id === undefined || id === null) {
      // A notification: never answered. One of them gives up a request that is waiting.
      if (method === 'notifications/cancelled' && client !== undefined) {
        const requestId = methodParams.requestId as RpcId;
        requestsInFlight.get(client)?.get(requestId)?.abort('cancelled');
      }
      return { httpStatus: 202 };
    }
    const controller = new AbortController();
    const forget = client === undefined ? undefined : noteInFlight(client, id as RpcId, controller);
    const stopWaiting = (): void => controller.abort('closed');
    signal?.addEventListener('abort', stopWaiting);
    try {
      return await answerRequest(id as RpcId, method, methodParams, controller);
    } finally {
      signal?.removeEventListener('abort', stopWaiting);
      forget?.();
    }
  };
}
