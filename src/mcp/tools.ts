import { describeStatus } from './statusView';
import type { EventStore } from './eventStore';
import { getEvent, listEvents, waitForEvent } from './eventTools';
import { NOT_CONNECTED_HINT } from './eventViews';
import { findInState } from './findInState';
import { NO_CONTROL_MESSAGE, STOPPED_HINT, type ServerControl } from './serverControl';
import { getState } from './stateTools';
import {
  readInteger,
  refuseUnknownArguments,
  ToolInputError,
  type ToolArguments,
} from './toolArguments';
import { TOOL_DEFINITIONS } from './toolDefinitions';

export { ToolInputError };

type ToolResult = Record<string, unknown>;

/** The tools that read what the app reported, and need an app to have reported. */
const STATE_TOOLS: Record<string, (store: EventStore, toolArguments: ToolArguments) => ToolResult> =
  {
    get_state: getState,
    find_in_state: findInState,
    list_events: listEvents,
    get_event: getEvent,
  };

/** Whether the server is listening for an app, and where. */
function describeServer(control: ServerControl): ToolResult {
  if (control.url === undefined) {
    return { running: false, stopped: STOPPED_HINT };
  }
  return { running: true, url: control.url, appsReportTo: `${control.url}/events` };
}

async function startServer(
  control: ServerControl | undefined,
  toolArguments: ToolArguments,
): Promise<ToolResult> {
  if (control === undefined) {
    throw new ToolInputError(NO_CONTROL_MESSAGE);
  }
  const port =
    toolArguments.port === undefined ? undefined : readInteger(toolArguments, 'port', 0, 1, 65535);
  const wasRunningAt = control.url;
  try {
    await control.start(port);
  } catch (error) {
    // The port is taken, or may not be used: something the caller can act on
    throw new ToolInputError((error as Error).message);
  }
  const result = describeServer(control);
  if (wasRunningAt !== undefined && wasRunningAt === control.url) {
    result.note = 'It was already running.';
  }
  return result;
}

async function stopServer(control: ServerControl | undefined): Promise<ToolResult> {
  if (control === undefined) {
    throw new ToolInputError(NO_CONTROL_MESSAGE);
  }
  const wasRunningAt = control.url;
  await control.stop();
  const result = describeServer(control);
  if (wasRunningAt === undefined) {
    result.note = 'It was already stopped.';
  }
  return result;
}

/**
 * Runs one tool and returns what it found. Throws `ToolInputError` for a call the
 * caller can put right, and an ordinary `Error` for a tool that does not exist.
 * `control` is the server the tools are served by; without it (a store on its own,
 * as in a test) `status` says nothing about the server and it cannot be started or stopped.
 */
export async function callTool(
  store: EventStore,
  name: string,
  toolArguments: ToolArguments,
  signal?: AbortSignal,
  control?: ServerControl,
): Promise<ToolResult> {
  const definition = TOOL_DEFINITIONS.find((tool) => tool.name === name);
  if (definition === undefined) {
    throw new Error(`Unknown tool: ${name}`);
  }
  refuseUnknownArguments(name, toolArguments, Object.keys(definition.inputSchema.properties));
  if (name === 'status') {
    const serverStatus = control === undefined ? {} : describeServer(control);
    return { ...serverStatus, ...describeStatus(store) };
  }
  if (name === 'start_server') {
    return startServer(control, toolArguments);
  }
  if (name === 'stop_server') {
    return stopServer(control);
  }
  if (name === 'wait_for_event') {
    return waitForEvent(store, toolArguments, signal);
  }
  if (store.session === undefined) {
    return { connected: false, hint: NOT_CONNECTED_HINT };
  }
  return STATE_TOOLS[name](store, toolArguments);
}
