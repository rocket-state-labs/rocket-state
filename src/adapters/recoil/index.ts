/**
 * `rocket-state/adapters/recoil`: reports the atoms of a `<RecoilRoot>` to the MCP server
 * (`npx rocket-state mcp`), where a coding agent reads its state and every change. It
 * imports Recoil's own hooks and nothing of Rocket State's engine.
 */
export { ReportRecoilState, useReportRecoilState } from './useReportRecoilState';
export type { ReportRecoilStateOptions } from './useReportRecoilState';
