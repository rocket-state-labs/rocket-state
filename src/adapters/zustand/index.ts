/**
 * `rocket-state/adapters/zustand`: reports a Zustand store to the MCP server
 * (`npx rocket-state mcp`), where a coding agent reads its state and every change.
 * It imports nothing of Zustand and nothing of Rocket State's engine.
 */
export { zustandReporter } from './zustandReporter';
export type { ZustandReporter, ZustandReporterOptions } from './zustandReporter';
export { reportZustandStore } from './reportZustandStore';
export type { ZustandStore, ReportZustandStoreOptions } from './reportZustandStore';
