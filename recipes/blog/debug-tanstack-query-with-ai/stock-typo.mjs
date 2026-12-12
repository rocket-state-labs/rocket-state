// stock-typo.mjs: the stock badge and the Reserve button, with the bug: the invalidation names
// a key no query has.
import { createElement as h } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

/** @param {{ server: ReturnType<typeof import('./server.mjs').makeServer>, staleTime?: number }} props */
export function Stock({ server, staleTime = 30_000 }) {
  const queryClient = useQueryClient();
  // #region stock
  const stock = useQuery({ queryKey: ['stock'], queryFn: server.getStock, staleTime });
  const reserve = useMutation({
    mutationKey: ['reserve'],
    mutationFn: server.reserve,
    // Returning the promise makes the mutation wait for the refetch
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stocks'] }), // the typo: the query is ['stock']
  });
  // #endregion stock
  return h(
    'div',
    null,
    h('p', { 'data-testid': 'badge' }, `Fuel cells in stock: ${stock.data?.fuelCells ?? '...'}`),
    h(
      'button',
      { 'data-testid': 'reserve', onClick: () => reserve.mutate('fuel-cell') },
      'Reserve one',
    ),
    h(
      'p',
      { 'data-testid': 'note' },
      reserve.isError ? `Could not reserve: ${reserve.error.message}` : '',
    ),
  );
}
