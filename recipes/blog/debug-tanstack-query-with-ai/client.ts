// client.ts: where the query client is made, and reported in development.
import { QueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

export function makeClient(): QueryClient {
  // #region client
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (process.env.NODE_ENV !== 'production') {
    reportQueryClient(queryClient, { identify: 'Queries', trackCalls: true });
  }
  // #endregion client
  return queryClient;
}
