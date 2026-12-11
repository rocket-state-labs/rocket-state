/**
 * `rocket-state/adapters/react`: React's `useState`, `useReducer` and `useMemo`, and React
 * 19's `useActionState` and `useOptimistic`, which also report the value they hold to the
 * MCP server (`npx rocket-state mcp`) when they are given a label as one more, last
 * argument; without it each is React's own hook. And `useReport()`, which reports any
 * value a component has committed (a context's, `useTransition`'s `isPending`, what
 * another library's hook returned), and `<Report>`, the same for a class component. It
 * imports React and nothing of Rocket State's engine.
 */
export { useState } from './useState';
export { useReducer } from './useReducer';
export { useMemo } from './useMemo';
export { useActionState } from './useActionState';
export { useOptimistic } from './useOptimistic';
export { Report, useReport, type ReportProps } from './useReport';
export type { ReportedHookOptions, ReducerActionArguments } from './hookOptions';
