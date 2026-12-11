import {
  listenForSessionStart,
  type ReportToSession,
  type SessionStartListener,
} from '../devtools/mcpSender';

/** Reports what one connected piece of state holds now, to the session it is given. */
export type ReportCurrentValue = (reportToSession: ReportToSession) => void;

/**
 * The live report of every label, in the order each took its label: one per label, so
 * that what is held here is bounded by the labels an app uses, however many stores it
 * makes. A report that is stopped, or that another under its label took the label from,
 * is not here.
 */
export const liveReports = new Map<string, ReportCurrentValue>();

/** Ends the session the adapters' switch started, while that session is on. */
let stopSessionOfSwitch: (() => void) | undefined;
/** `true` while `rocketStateMcp.enable()` is starting a session. */
let isSwitchStarting = false;

/**
 * Hears of every session as it starts, whichever switch started it: the adapters' own
 * (`rocketStateMcp.enable()`), or the DevTools bridge's in an app that has pods as well.
 *
 * The server of a new session knows nothing, and a store connected before it may not
 * change for a long time: so the session is told at once what every connected store
 * holds. And a program has one session: when the bridge starts one while the switch's
 * is on, the switch's is ended here, before the new one is the one that is on.
 */
const sessionStarted: SessionStartListener = (reportToSession, stopSession) => {
  const stopReplacedSession = stopSessionOfSwitch;
  stopSessionOfSwitch = isSwitchStarting ? stopSession : undefined;
  stopReplacedSession?.();
  // (The map itself, not a copy: a store that is connected while another is read is
  // told too, and one that is stopped or loses its label meanwhile is not)
  for (const reportCurrentValue of liveReports.values()) {
    reportCurrentValue(reportToSession);
  }
};

/**
 * Starts listening for sessions. Called as the first store is connected and as the
 * switch is turned on, not as this module loads: an app that imports an adapter and
 * uses none of it sets nothing.
 */
export function watchSessions(): void {
  listenForSessionStart(sessionStarted);
}

/** Runs `startSession`, and remembers the session it starts as the switch's own. */
export function startSessionOfSwitch(startSession: () => void): void {
  watchSessions();
  isSwitchStarting = true;
  try {
    startSession();
  } finally {
    isSwitchStarting = false;
  }
}

/**
 * Ends the session the switch started, if it is still on. One the bridge started, or
 * one that replaced the switch's, is not the switch's to end, and is left on.
 */
export function endSessionOfSwitch(): void {
  const stopSession = stopSessionOfSwitch;
  stopSessionOfSwitch = undefined;
  stopSession?.();
}
