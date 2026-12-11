import { it } from 'vitest';
import {
  QueryClient,
  QueryClientProvider,
  queryOptions,
  useMutation,
  useQuery,
  type MutationFunction,
} from '@tanstack/react-query';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';
import {
  captureScenes,
  CouponFields,
  formatMoney,
  FUEL_CELL,
  ShopPage,
  totalOf,
  type CartLine,
  type ShopProps,
} from './harness';

interface Cart {
  items: CartLine[];
  coupon: string | null;
  total: number;
}

/**
 * The shop's server, in memory: it keeps the cart and works out its total, as a real one
 * would. Each answer is a copy, as one that came over the network is.
 */
function createServer() {
  let cart: Cart = { items: [], coupon: null, total: 0 };
  const answer = (): Cart => structuredClone(cart);
  return {
    getCart: async () => answer(),
    postItem: async (line: CartLine) => {
      const items = [...cart.items, line];
      cart = { ...cart, items, total: totalOf(items, cart.coupon) };
      return answer();
    },
    postCoupon: async (code: string) => {
      cart = { ...cart, coupon: code, total: totalOf(cart.items, code) };
      return answer();
    },
  };
}

/** The shop over TanStack Query: the cart is server state, and every change refetches it. */
function createShop() {
  const server = createServer();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const cartQuery = queryOptions({ queryKey: ['cart'], queryFn: server.getCart });

  /** A mutation of the cart: when the server took it, the cart is fetched again. */
  function cartMutation<Variables>(name: string, mutationFn: MutationFunction<Cart, Variables>) {
    return {
      mutationKey: [name],
      mutationFn,
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
    };
  }

  function AddButton() {
    const addItem = useMutation(cartMutation('addItem', server.postItem));
    return (
      <button data-shop="add" onClick={() => addItem.mutate({ ...FUEL_CELL, qty: 1 })}>
        Add to cart
      </button>
    );
  }

  function CartBadgeReadOnce() {
    const cart = queryClient.getQueryData<Cart>(['cart']);
    return <b data-shop="badge">{cart?.items.length ?? 0}</b>;
  }

  function CartBadge() {
    const { data: cart } = useQuery(cartQuery);
    return <b data-shop="badge">{cart?.items.length ?? 0}</b>;
  }

  function CouponForm() {
    const applyCoupon = useMutation(cartMutation('applyCoupon', server.postCoupon));
    return <CouponFields onApply={(code) => applyCoupon.mutate(code)} />;
  }

  function Total() {
    const { data: cart } = useQuery(cartQuery);
    return <span data-shop="total">{formatMoney(cart?.total ?? 0)}</span>;
  }

  function Shop({ badge, hasCouponForm }: ShopProps) {
    return (
      <QueryClientProvider client={queryClient}>
        <ShopPage
          addButton={<AddButton />}
          badge={badge === 'once' ? <CartBadgeReadOnce /> : <CartBadge />}
          couponForm={hasCouponForm ? <CouponForm /> : null}
          total={<Total />}
        />
      </QueryClientProvider>
    );
  }

  return { Shop, queryClient };
}

const CART_LABEL = 'Queries ["cart"]';
const cartPath = (path: string) => `${JSON.stringify([CART_LABEL])}${path}`;

it('captures what the server shows of the shop in TanStack Query', () =>
  captureScenes({
    library: 'tanstack-query',
    packages: ['@tanstack/react-query', '@tanstack/query-core'],
    start(port) {
      rocketStateMcp.enable({ name: 'Orbit Supply', port });
      const shop = createShop();
      const stopReporting = reportQueryClient(shop.queryClient, {
        identify: 'Queries',
        trackCalls: true,
      });
      return {
        Shop: shop.Shop,
        stop() {
          stopReporting();
          shop.queryClient.clear();
          rocketStateMcp.disable();
        },
      };
    },
    readPaths: { triage: cartPath('.data.items'), feature: cartPath('.data.coupon') },
    eventToRead: (events) =>
      events.find((event) =>
        (event.changes as Array<{ path: string }> | undefined)?.some((change) =>
          change.path.endsWith('.data.total'),
        ),
      ) ?? events[0],
  }));
