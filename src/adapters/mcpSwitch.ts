import {
  createMcpSender,
  readActiveSession,
  stopActiveSession,
  type ReportToSession,
} from '../devtools/mcpSender';
import type { RocketStateMcp } from '../types';
import { reportEverythingConnected } from './reportedState';

/** The session this switch started, from `enable()` to `disable()`. */
let sessionOfThisSwitch: ReportToSession | undefined;

/**
 * Starts and ends the MCP session of an app that has no pods: it loads the sender and
 * nothing of the engine. A program has one session at a time, so this switch and the
 * DevTools bridge (`rocketStateReduxDevTools.enable({ mcp })`, for an app that has pods
 * as well) never run two: `enable()` here joins a session that is on, and the bridge's
 * replaces the one this switch started. Either way the adapters report to the one
 * that is on.
 */
export const rocketStateMcp: RocketStateMcp = {
  enable(options) {
    if (readActiveSession() !== undefined) {
      return;
    }
    createMcpSender(options ?? {}, options?.name ?? 'Rocket State');
    sessionOfThisSwitch = readActiveSession();
    // What was connected before the switch was turned on is state the server must show
    reportEverythingConnected();
  },

  disable() {
    // (A session the bridge started, or one that replaced this switch's, is not this
    // switch's to end)
    if (sessionOfThisSwitch !== undefined && readActiveSession() === sessionOfThisSwitch) {
      stopActiveSession();
    }
    sessionOfThisSwitch = undefined;
  },

  isEnabled() {
    return readActiveSession() !== undefined;
  },
};
