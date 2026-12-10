/**
 * One log of every change, with who made it.
 *
 * The gap it fills: in Redux every change is an action in one store, which gives an
 * audit trail for free. In Rocket State a change is a method call on some pod.
 *
 * But the DevTools bridge already reports every labelled change in one stream: the
 * API that made it and its label (`pod/Cart`), the `origin(...)` it was given, the
 * pods that triggered a reaction, and the state of every labelled pod afterwards.
 * The bridge talks to whatever object sits where the Redux DevTools extension
 * would be, so a log is that object. A real extension keeps receiving everything.
 */
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

export interface ChangeRecord {
  /** What made the change and its label: `pod/Cart`, `reducerPod/Settings`, `satellite/Save cart`. */
  type: string;
  /** The `origin(...)` of the write, or the labelled reaction that made it. */
  origin: string | undefined;
  /** A reducer's action, an async pod's `{ status, args }`, or `{ triggeredBy }` for a reaction. */
  payload: unknown;
  /** The value of every labelled pod after the change, by label. */
  state: Readonly<Record<string, unknown>>;
  at: number;
}

interface DevToolsConnection {
  init(state: unknown): void;
  send(action: { type: string; payload?: unknown }, state: unknown): void;
}
interface DevToolsExtension {
  connect(options: { name: string }): DevToolsConnection;
}
type Globals = { __REDUX_DEVTOOLS_EXTENSION__?: DevToolsExtension };

// #region snippet
/** Starts logging every labelled change. Call it before the pods you care about change. */
export function recordChanges(onChange?: (record: ChangeRecord) => void) {
  const log: ChangeRecord[] = [];
  const globals = globalThis as Globals;
  const extension = globals.__REDUX_DEVTOOLS_EXTENSION__;
  globals.__REDUX_DEVTOOLS_EXTENSION__ = {
    connect(options) {
      const connection = extension?.connect(options);
      return {
        init: (state) => connection?.init(state),
        send(action, state) {
          const [type, origin] = action.type.split(' [origin] ');
          const record: ChangeRecord = {
            type,
            origin,
            payload: action.payload,
            state: state as Record<string, unknown>,
            at: Date.now(),
          };
          log.push(record);
          onChange?.(record);
          connection?.send(action, state);
        },
      };
    },
  };
  rocketStateReduxDevTools.enable();
  return {
    log,
    stop() {
      rocketStateReduxDevTools.disable();
      globals.__REDUX_DEVTOOLS_EXTENSION__ = extension;
    },
  };
}
// #endregion snippet
