/**
 * `rocket-state/adapters/mobx`: reports a MobX observable or store to the MCP server
 * (`npx rocket-state mcp`), where a coding agent reads its state and every change,
 * with the name of the action that made it. It imports a few functions of MobX
 * (MobX 6.0.0 and later, a peer dependency) and nothing of Rocket State's engine.
 */
export { reportMobxObservable } from './reportMobxObservable';
export type { ReportMobxObservableOptions } from './reportMobxObservable';
