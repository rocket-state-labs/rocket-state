/**
 * `rocket-state/adapters`: the switch of an app that keeps its state in other libraries,
 * `broadcast()`, an event of the app's own, and `reportStore()`, for any store that has a
 * `subscribe` and a `getSnapshot`.
 * Each library has an adapter of its own beside it (`rocket-state/adapters/redux`,
 * `/zustand`, `/mobx`, `/valtio`, `/jotai`, `/recoil`, `/legend-state`, `/xstate`,
 * `/react`, `/tanstack-query`), and every adapter reports to the one session that is on.
 */
export { rocketStateMcp } from './mcpSwitch';
// (A module of its own: an app that calls it and turns the session on in development
// only ships the function and none of the sender)
export { broadcast } from './broadcast';
// (What the MCP server is never sent unless `redact` says otherwise: a list to add to)
export { defaultRedactedKeys } from '../devtools/redaction';
// (A store of the app's own, or of a library that has no adapter: any `subscribe` and
// `getSnapshot`)
export { reportStore } from './reportStore';
export type { ReportStoreOptions, StoreChangeCause, StoreSubscription } from './reportStore';

export type { RocketStateMcp, McpSessionOptions, McpOptions, McpConnectionOptions } from '../types';
