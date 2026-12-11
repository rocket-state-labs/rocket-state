/**
 * `rocket-state/adapters/tanstack-query`: reports the queries and mutations of a TanStack
 * Query client (`@tanstack/query-core` 4 and 5, the client every binding re-exports) to the
 * MCP server (`npx rocket-state mcp`), where a coding agent reads each query's state and
 * every change with the action that made it. It imports nothing of TanStack Query and
 * nothing of Rocket State's engine.
 */
export { reportQueryClient } from './reportQueryClient';
export type {
  ReportQueryClientOptions,
  TanStackMutation,
  TanStackMutationState,
  TanStackQuery,
  TanStackQueryClient,
  TanStackQueryState,
} from './queryClientTypes';
