/**
 * `rocket-state/adapters/valtio`: reports a Valtio `proxy()` state to the MCP server
 * (`npx rocket-state mcp`), where a coding agent reads its state and every change.
 * It imports `subscribe` and `snapshot` from `valtio/vanilla` (no React) and nothing of
 * Rocket State's engine. It works with Valtio 1.0.0 and later.
 */
export { reportValtioProxy } from './reportValtioProxy';
export type { ReportValtioProxyOptions } from './reportValtioProxyWith';
