import { readActiveSession } from '../devtools/mcpSender';
import type { InstrumentationEvent } from '../types';
import { reportEverythingConnected } from './reportedState';

/**
 * Tells the MCP server that something happened which is no change of state:
 * `broadcast('checkout started', { cartId })`. Call it anywhere: an event handler, an
 * effect, a middleware. The server lists it as the event `broadcast/<name>`, with the
 * payload, and with where it came from when `originName` says so
 * (`broadcast('saved', undefined, 'Toolbar')`).
 *
 * This is the `broadcast()` of an app that has no pods: it reaches the session through
 * the sender alone, and loads none of the engine. An app that has pods uses the one of
 * `rocket-state/devtools`, which Redux DevTools hears as well and which names the
 * satellite or the launch it was called in; either reaches the one session that is on.
 *
 * It does nothing until a session is on, keeps nothing for later, and never throws into
 * the code that calls it.
 */
export function broadcast(name: string, payload?: unknown, originName?: string): void {
  const reportToSession = readActiveSession();
  // (A name that is no string, which the types refuse, reports nothing, as the other
  // `broadcast()` rules: it would be an event nobody could ask for by name)
  if (reportToSession === undefined || typeof name !== 'string') {
    return;
  }
  // The server of a session the bridge started may not have heard of the stores yet
  reportEverythingConnected(reportToSession);
  const event: InstrumentationEvent = { source: 'broadcast', identify: name, action: payload };
  if (originName !== undefined) {
    event.origin = originName;
  }
  reportToSession(event, false);
}
