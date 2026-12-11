/**
 * `rocket-state/adapters/react`: React's `useState`, `useReducer` and `useMemo`, which
 * also report the value they hold to the MCP server (`npx rocket-state mcp`) when they
 * are given a label as one more, last argument. Without it each is React's own hook.
 * It imports React and nothing of Rocket State's engine.
 */
export { useState } from './useState';
export { useReducer } from './useReducer';
export { useMemo } from './useMemo';
export type { ReportedHookOptions, ReducerActionArguments } from './hookOptions';
