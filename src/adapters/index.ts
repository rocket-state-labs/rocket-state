/**
 * `rocket-state/adapters`: the switch of an app that keeps its state in other libraries.
 * Each library has an adapter of its own beside it (`rocket-state/adapters/redux`,
 * `/zustand`, `/mobx`, `/valtio`, `/jotai`, `/recoil`, `/legend-state`, `/react`), and
 * every adapter reports to the one session that is on.
 */
export { rocketStateMcp } from './mcpSwitch';

export type { RocketStateMcp, McpSessionOptions, McpOptions, McpConnectionOptions } from '../types';
