/**
 * `rocket-state/adapters/legend-state`: reports a Legend-State observable (1.2.0 and
 * later, and the pre-releases of version 3) to the MCP server (`npx rocket-state mcp`),
 * where a coding agent reads its state and every change. It imports nothing of
 * Legend-State and nothing of Rocket State's engine.
 */
export { reportLegendObservable } from './reportLegendObservable';
export type {
  LegendObservable,
  LegendChange,
  LegendLoadingState,
  ReportLegendObservableOptions,
} from './reportLegendObservable';
