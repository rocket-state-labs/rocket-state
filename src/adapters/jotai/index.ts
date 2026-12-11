/**
 * `rocket-state/adapters/jotai`: reports Jotai atoms (`reportJotaiAtoms`) and the members
 * of a family of atoms (`reportJotaiFamily`) to the MCP server (`npx rocket-state mcp`),
 * where a coding agent reads their state and every change, with the write that made it.
 * It imports nothing of Jotai and nothing of Rocket State's engine.
 */
export { reportJotaiAtoms } from './reportJotaiAtoms';
export { reportJotaiFamily } from './reportJotaiFamily';
export type {
  JotaiAtom,
  JotaiFamily,
  JotaiFamilyEvent,
  JotaiStore,
  JotaiWritableAtom,
  ReportedJotaiAtoms,
  ReportJotaiAtomsOptions,
  ReportJotaiFamilyOptions,
} from './jotaiTypes';
