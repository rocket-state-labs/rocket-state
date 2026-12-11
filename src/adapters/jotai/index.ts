/**
 * `rocket-state/adapters/jotai`: reports Jotai atoms to the MCP server
 * (`npx rocket-state mcp`), where a coding agent reads their state and every change.
 * It imports nothing of Jotai and nothing of Rocket State's engine.
 */
export { reportJotaiAtoms } from './reportJotaiAtoms';
export type { JotaiAtom, JotaiStore, ReportedJotaiAtoms } from './reportJotaiAtoms';
