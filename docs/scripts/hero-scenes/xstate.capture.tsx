import { it } from 'vitest';
import { assign, createActor, setup, type SnapshotFrom } from 'xstate';
import { useSelector } from '@xstate/react';
import { rocketStateMcp } from 'rocket-state/adapters';
import { xstateInspector } from 'rocket-state/adapters/xstate';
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

/** The cart as a machine: its context holds the lines, the coupon and the total. */
const cartMachine = setup({
  types: {
    context: {} as { items: CartLine[]; coupon: string | null; total: number },
    events: {} as { type: 'ADD_ITEM'; line: CartLine } | { type: 'APPLY_COUPON'; code: string },
  },
  actions: {
    updateTotal: assign({ total: ({ context }) => totalOf(context.items, context.coupon) }),
  },
}).createMachine({
  id: 'cart',
  context: { items: [], coupon: null, total: 0 },
  on: {
    ADD_ITEM: {
      actions: [assign({ items: ({ context, event }) => [...context.items, event.line] }), 'updateTotal'],
    },
    APPLY_COUPON: {
      actions: [assign({ coupon: ({ event }) => event.code }), 'updateTotal'],
    },
  },
});

type CartSnapshot = SnapshotFrom<typeof cartMachine>;

const itemCount = (snapshot: CartSnapshot) => snapshot.context.items.length;
const cartTotal = (snapshot: CartSnapshot) => snapshot.context.total;

/** The shop around one cart actor, reported by the inspector it was created with. */
function createShop() {
  const inspect = xstateInspector({ identify: 'Cart' });
  const cartActor = createActor(cartMachine, { inspect }).start();

  function AddButton() {
    return (
      <button
        data-shop="add"
        onClick={() => cartActor.send({ type: 'ADD_ITEM', line: { ...FUEL_CELL, qty: 1 } })}
      >
        Add to cart
      </button>
    );
  }

  function CartBadgeReadOnce() {
    const count = cartActor.getSnapshot().context.items.length;
    return <b data-shop="badge">{count}</b>;
  }

  function CartBadge() {
    const count = useSelector(cartActor, itemCount);
    return <b data-shop="badge">{count}</b>;
  }

  function CouponForm() {
    return <CouponFields onApply={(code) => cartActor.send({ type: 'APPLY_COUPON', code })} />;
  }

  function Total() {
    return <span data-shop="total">{formatMoney(useSelector(cartActor, cartTotal))}</span>;
  }

  function Shop({ badge, hasCouponForm }: ShopProps) {
    return (
      <ShopPage
        addButton={<AddButton />}
        badge={badge === 'once' ? <CartBadgeReadOnce /> : <CartBadge />}
        couponForm={hasCouponForm ? <CouponForm /> : null}
        total={<Total />}
      />
    );
  }

  return {
    Shop,
    stop() {
      cartActor.stop();
      inspect.stopReporting();
    },
  };
}

it('captures what the server shows of the shop in XState', () =>
  captureScenes({
    library: 'xstate',
    packages: ['xstate', '@xstate/react'],
    start(port) {
      rocketStateMcp.enable({ name: 'Orbit Supply', port });
      const shop = createShop();
      return {
        Shop: shop.Shop,
        stop() {
          shop.stop();
          rocketStateMcp.disable();
        },
      };
    },
    readPaths: { triage: 'Cart.context.items', feature: 'Cart.context.coupon' },
    eventToRead: (events) =>
      events.find((event) =>
        (event.changes as Array<{ path: string }> | undefined)?.some(
          (change) => change.path === 'Cart.context.total',
        ),
      ) ?? events[0],
  }));
