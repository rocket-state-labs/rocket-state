import { setInstrumentationListener, type InstrumentationListener } from '../instrumentation';
import { runUntracked } from '../tracking';
import type { InstrumentationEvent, RocketStateReduxDevTools } from '../types';
import { carriesState } from '../mcp/wire';
import { createMcpSender, type McpSender } from './mcpSender';
import { resolveInstrumentationEvent } from './resolveEvent';

interface DevToolsAction {
  type: string;
  payload?: unknown;
}

/** The part of a Redux DevTools connection this bridge uses. */
interface ReduxDevToolsConnection {
  init(state: unknown): void;
  send(action: DevToolsAction, state: unknown): void;
}

/** The part of `__REDUX_DEVTOOLS_EXTENSION__` this bridge uses. */
interface ReduxDevToolsExtension {
  connect(options: { name: string }): ReduxDevToolsConnection;
  disconnect?(): void;
}

type StateTree = Readonly<Record<string, unknown>>;

/** The extension this bridge is connected to, if there is one and the bridge is enabled. */
let connectedExtension: ReduxDevToolsExtension | undefined;

/** `true` from `enable()` to `disable()`: reporting to the extension, to the MCP server, or to both. */
let isReporting = false;

/** What sends to the MCP server, from `enable({ mcp })` to `disable()`. */
let mcpSender: McpSender | undefined;

/** Latest value of every labelled pod, keyed by its `identify` label. */
let stateTree: StateTree = {};

/** Read on demand, never at import time, so the module stays SSR-safe. */
function findExtension(): ReduxDevToolsExtension | undefined {
  const globals = globalThis as { __REDUX_DEVTOOLS_EXTENSION__?: ReduxDevToolsExtension };
  return globals.__REDUX_DEVTOOLS_EXTENSION__;
}

/** An extension that throws is treated as one that is not there, here as in `connect` and `send`. */
function disconnectQuietly(extension: ReduxDevToolsExtension | undefined): void {
  if (typeof extension?.disconnect === 'function') {
    try {
      extension.disconnect();
    } catch {
      // Nothing to do about it
    }
  }
}

/** A reaction's payload says what it produced (if anything) and which pods triggered it. */
function createPayload(event: InstrumentationEvent): unknown {
  if (event.action !== undefined) {
    // A reducer pod's dispatched action, an async pod's `{ status, args }`, or the
    // payload of a `broadcast()`
    return event.action;
  }
  const triggeredBy = event.triggeredBy;
  if (triggeredBy === undefined) {
    return undefined;
  }
  // A pod's value is already in the state tree; a reaction's value exists nowhere else
  if (event.value === undefined || carriesState(event.source)) {
    return { triggeredBy };
  }
  return { value: event.value, triggeredBy };
}

function createAction(event: InstrumentationEvent): DevToolsAction {
  const name = `${event.source}/${event.identify}`;
  // `pod/Cart [origin] CheckoutButton`: readable in the action list, without opening the action
  const type = event.origin === undefined ? name : `${name} [origin] ${event.origin}`;
  const payload = createPayload(event);
  return payload === undefined ? { type } : { type, payload };
}

/**
 * Bridges labelled pods, satellites, listeners, and hooks to the Redux DevTools
 * extension, and to the MCP server when `enable({ mcp })` asks for it. Either one is
 * enough to report: a browser an LLM drives and React Native have no extension.
 */
export const rocketStateReduxDevTools: RocketStateReduxDevTools = {
  enable(options) {
    if (isReporting) {
      return;
    }
    const extension = findExtension();
    const mcpOptions = options?.mcp;
    if (extension === undefined && mcpOptions === undefined) {
      return;
    }
    const name = options?.name ?? 'Rocket State';
    // (First: an `mcp` option that cannot be used throws before anything is connected)
    const sender = mcpOptions === undefined ? undefined : createMcpSender(mcpOptions, name);
    let connection: ReduxDevToolsConnection | undefined;
    try {
      connection = extension?.connect({ name });
      connection?.init({});
    } catch {
      // An extension that fails is treated as one that is not there: the app must
      // start all the same, and the MCP server is still reported to
      if (connection !== undefined) {
        // (Opened, and of no use: closed again, so that a later `enable()` does not
        // leave a second connection beside it)
        disconnectQuietly(extension);
      }
      connection = undefined;
    }
    if (connection === undefined && sender === undefined) {
      return;
    }
    connectedExtension = connection === undefined ? undefined : extension;
    mcpSender = sender;
    isReporting = true;
    stateTree = {};
    // Untracked: reporting is never seen by the app. The bridge reads the app's values
    // (a `toJSON()` may read a pod) while a satellite runs, and what it reads must not
    // become what that satellite depends on, nor run it again when it changes
    setInstrumentationListener((...rawEvent) => runUntracked(() => report(...rawEvent)));

    function report(...rawEvent: Parameters<InstrumentationListener>): void {
      const event = resolveInstrumentationEvent(...rawEvent);
      if (event === undefined) {
        return;
      }
      const updatesState = carriesState(event.source);
      if (connection !== undefined) {
        if (updatesState) {
          // A new tree object per change, so DevTools can diff and time-travel between states
          stateTree = { ...stateTree, [event.identify]: event.value };
        }
        try {
          connection.send(createAction(event), stateTree);
        } catch {
          // Reporting must never fail the write that is being reported
        }
      }
      sender?.reportToServer(event, updatesState);
    }
  },

  disable() {
    if (!isReporting) {
      return;
    }
    const extension = connectedExtension;
    setInstrumentationListener(undefined);
    connectedExtension = undefined;
    isReporting = false;
    stateTree = {};
    // What this session still had waiting must not arrive after the next one has begun
    mcpSender?.stopSending();
    mcpSender = undefined;
    disconnectQuietly(extension);
  },

  isEnabled() {
    return isReporting;
  },
};
