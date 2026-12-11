/**
 * The live stage of TanStack Query's pages: a real `QueryClient` of `@tanstack/query-core`,
 * the real `reportQueryClient()` with `trackCalls`, and a session of its own (`runStage`).
 * Every button does what a component would (mount `useQuery`'s observer, run a mutation, call
 * the client); what the session sent and what an agent reads of it are drawn by the page.
 *
 * The orders "server" answers inside this worker, after a delay: no request leaves the page.
 * Its code is the code the setup page shows: keep the two alike.
 */
import {
  environmentManager,
  MutationObserver,
  QueryClient,
  QueryObserver,
  type Query,
} from '@tanstack/query-core';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';
import { runStage } from '../../hub/stage/runStage';

// A worker has no `window`, which query-core takes for a server: it would then set no timer
// for staleness and retry nothing. The app on the stage is a browser's
environmentManager.setIsServer(() => false);

interface Order {
  id: number;
  item: string;
}

/** An error as an HTTP client throws one: what it holds beside its message is never sent. */
class HttpError extends Error {
  override name = 'HttpError';
  constructor(
    message: string,
    readonly request: { headers: Record<string, string> },
  ) {
    super(message);
  }
}

/** How long the stage's server takes to answer, so that each step is seen apart. */
const ANSWER_MILLISECONDS = 700;
const ORDER_MILLISECONDS = 900;
/** How long the orders stay fresh, and how long the cache keeps them once nobody reads them. */
const STALE_MILLISECONDS = 4000;
const GARBAGE_MILLISECONDS = 5000;

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** The word TanStack Query's devtools show for a query, by their rule. */
function describeQuery(query: Query | undefined): string {
  if (query === undefined) {
    return 'gone from the cache';
  }
  if (query.state.fetchStatus === 'fetching') {
    return 'fetching';
  }
  if (query.getObserversCount() === 0) {
    return 'inactive';
  }
  return query.isStale() ? 'stale' : 'fresh';
}

runStage({
  sessionName: 'Orbit Supply',
  createApp(showView) {
    let savedOrders: Order[] = [
      { id: 1, item: 'Fuel cell' },
      { id: 2, item: 'Heat shield' },
    ];
    let user: string | null = null;

    const queryClient = new QueryClient();
    const stopReporting = reportQueryClient(queryClient, { identify: 'Queries', trackCalls: true });
    const stopHearingQueries = queryClient.getQueryCache().subscribe(showView);
    const stopHearingMutations = queryClient.getMutationCache().subscribe(showView);

    // What `useQuery({ queryKey: ['orders'], ... })` makes as the list mounts
    let ordersObserver: QueryObserver<Order[], Error, Order[], Order[], string[]> | undefined;
    let unmountOrders: (() => void) | undefined;
    const ordersQuery = {
      queryKey: ['orders'],
      queryFn: async () => {
        const answer = savedOrders;
        await wait(ANSWER_MILLISECONDS);
        return answer;
      },
      staleTime: STALE_MILLISECONDS,
      gcTime: GARBAGE_MILLISECONDS,
    };

    let unmountOrderSeven: (() => void) | undefined;
    const orderSeven = new QueryObserver(queryClient, {
      queryKey: ['order', 7],
      queryFn: async (): Promise<Order> => {
        await wait(300);
        throw new HttpError('Request failed with status code 503', {
          headers: { Authorization: 'Bearer sk_live_4f9c2e71' },
        });
      },
      retry: 2,
      retryDelay: 500,
    });

    const placeOrder = new MutationObserver(queryClient, {
      mutationKey: ['placeOrder'],
      mutationFn: async (item: string) => {
        await wait(ORDER_MILLISECONDS);
        const order = { id: savedOrders.length + 1, item };
        savedOrders = [...savedOrders, order];
        return order;
      },
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ['orders'] }),
    });

    const signIn = new MutationObserver(queryClient, {
      mutationKey: ['login'],
      mutationFn: async (credentials: { email: string; password: string }) => {
        await wait(300);
        return { user: credentials.email.split('@')[0], accessToken: 'tok_4f9c2e71' };
      },
      onSuccess: (session) => {
        user = session.user;
      },
    });

    const items = ['Antenna', 'Star tracker', 'Fuel line', 'Docking port'];

    const actions: Record<string, () => unknown> = {
      open() {
        if (unmountOrders !== undefined) {
          return undefined;
        }
        const observer = new QueryObserver(queryClient, ordersQuery);
        ordersObserver = observer;
        unmountOrders = observer.subscribe(showView);
        return undefined;
      },
      close() {
        unmountOrders?.();
        unmountOrders = undefined;
        ordersObserver = undefined;
        showView();
      },
      order: () => placeOrder.mutate(items[(savedOrders.length - 2) % items.length]),
      typo: () => queryClient.invalidateQueries({ queryKey: ['Orders'] }),
      orderSeven() {
        if (unmountOrderSeven === undefined) {
          unmountOrderSeven = orderSeven.subscribe(showView);
          return undefined;
        }
        return orderSeven.refetch();
      },
      signIn: () => signIn.mutate({ email: 'ada@orbit.supply', password: 'hunter2' }),
    };

    return {
      controls: [
        { id: 'open', label: 'Open the orders', note: 'useQuery mounts' },
        { id: 'close', label: 'Close the orders', note: 'its last observer leaves' },
        { id: 'order', label: 'Place an order', note: 'onSuccess invalidates' },
        { id: 'typo', label: 'Refresh with a typo', note: "the key ['Orders']" },
        { id: 'signIn', label: 'Sign in', note: 'sends a password' },
        { id: 'orderSeven', label: 'Load order 7', note: 'the server answers 503', tone: 'throws' },
      ],
      readView() {
        const orders = queryClient.getQueryData<Order[]>(['orders']);
        const seven = queryClient.getQueryState(['order', 7]);
        let shownOrders = 'closed';
        if (ordersObserver !== undefined) {
          shownOrders = orders === undefined ? 'loading' : orders.map((order) => order.item).join(', ');
        }
        let shownSeven = 'not loaded';
        if (seven?.status === 'error') {
          shownSeven = 'failed: 503';
        } else if (seven?.fetchStatus === 'fetching') {
          shownSeven = `loading, try ${seven.fetchFailureCount + 1}`;
        }
        return [
          { name: 'Orders', value: shownOrders },
          { name: 'The orders query', value: describeQuery(queryClient.getQueryCache().find({ queryKey: ['orders'] })) },
          { name: 'Order 7', value: shownSeven },
          { name: 'Signed in', value: user ?? 'no' },
        ];
      },
      act(controlId) {
        return actions[controlId]?.();
      },
      stop() {
        unmountOrders?.();
        unmountOrderSeven?.();
        stopHearingQueries();
        stopHearingMutations();
        stopReporting();
        queryClient.clear();
      },
    };
  },
});
