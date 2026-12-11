/**
 * `rocket-state/adapters`: the switch of an app that keeps its state in other libraries,
 * and `broadcast()`, an event of the app's own.
 * Each library has an adapter of its own beside it (`rocket-state/adapters/redux`,
 * `/zustand`, `/mobx`, `/valtio`, `/jotai`, `/recoil`, `/legend-state`, `/react`), and
 * every adapter reports to the one session that is on.
 */
export { rocketStateMcp } from './mcpSwitch';
// (A module of its own: an app that calls it and turns the session on in development
// only ships the function and none of the sender)
export { broadcast } from './broadcast';

export type { RocketStateMcp, McpSessionOptions, McpOptions, McpConnectionOptions } from '../types';
