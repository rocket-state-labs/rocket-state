/**
 * `rocket-state/adapters/recoil`: reports the atoms, and if asked the selectors, of a
 * `<RecoilRoot>` to the MCP server (`npx rocket-state mcp`), where a coding agent reads its
 * state and every change. It imports Recoil's own hooks and nothing of Rocket State's
 * engine. It works with Recoil 0.0.11 and later, up to 0.7.7, the last release: 0.0.11 is
 * the first whose snapshots list their atoms.
 */
export { ReportRecoilState, useReportRecoilState } from './useReportRecoilState';
export type { ReportRecoilStateOptions, ReportRecoilStateProps } from './useReportRecoilState';
export type { RecoilFamilyMember, RecoilNodeDescription } from './recoilNodeDescription';
