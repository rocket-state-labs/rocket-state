// #region snippet
import { QueryClient } from '@tanstack/react-query';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';

export const queryClient = new QueryClient();

reportQueryClient(queryClient, {
  identify: 'Queries',
  trackCalls: true,
});
// #endregion snippet
