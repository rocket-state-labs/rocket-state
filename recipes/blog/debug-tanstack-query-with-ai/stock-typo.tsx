// stock-typo.tsx: the stock badge and the Reserve button, with the bug: the invalidation names a
// key no query has.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Server } from './server.ts';

export function Stock({ server, staleTime = 30_000 }: { server: Server; staleTime?: number }) {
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
  return (
    <div>
      <p data-testid="badge">Fuel cells in stock: {stock.data?.fuelCells ?? '...'}</p>
      <button data-testid="reserve" onClick={() => reserve.mutate('fuel-cell')}>
        Reserve one
      </button>
      <p data-testid="note">
        {reserve.isError ? `Could not reserve: ${reserve.error.message}` : ''}
      </p>
    </div>
  );
}
