import { createMcpSender, readActiveSession } from '../devtools/mcpSender';
import type { RocketStateMcp } from '../types';
import { endSessionOfSwitch, startSessionOfSwitch } from './sessions';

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
    // (What was connected before the switch was turned on is told to the session as it
    // starts: `sessions.ts`)
    startSessionOfSwitch(() => createMcpSender(options ?? {}, options?.name ?? 'Rocket State'));
  },

  disable() {
    endSessionOfSwitch();
  },

  isEnabled() {
    return readActiveSession() !== undefined;
  },
};
