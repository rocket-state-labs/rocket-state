/**
 * `rocket-state/adapters/xstate`: reports an XState actor (XState 5) and its children, or
 * a store or atom of XState Store (`@xstate/store`), to the MCP server
 * (`npx rocket-state mcp`), where a coding agent reads its state and every event. It
 * imports nothing of either library and nothing of Rocket State's engine.
 */
export { xstateInspector } from './xstateInspector';
export type { XStateInspector } from './xstateInspector';
export { reportXStateActor } from './reportXStateActor';
export { reportXStateStore } from './reportXStateStore';
export type {
  ReportXStateStoreOptions,
  ReportXStateAtomOptions,
  XStateAtom,
  XStateStore,
  XStateSubscribable,
  XStateSubscription,
} from './reportXStateStore';
export type {
  ReportXStateActorOptions,
  ReportXStateOptions,
  XStateActor,
  XStateActorState,
  XStateEvent,
  XStateInspectionEvent,
  XStateInspectionObserver,
  XStateSystem,
} from './xstateTypes';
export type { XStateStoreState } from './storeState';
