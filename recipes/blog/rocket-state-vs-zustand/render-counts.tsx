// render-counts.tsx: the same cart three times. A: Zustand with one selector per field. B: Zustand
// with the hook called bare. C: Rocket State pods. The same five components and the same five
// writes; after each write it prints which components ran again, and how many times a function
// that computes a value (the item count, the total) ran. Counts only, never timings.
import { act, type JSX } from 'react';
import { createRoot } from 'react-dom/client';
import { create } from 'zustand';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';
import { newRoot } from './dom.ts';

interface Item {
  id: string;
  price: number;
}
interface CartState {
  items: Item[];
  coupon: string;
  user: { name: string };
  theme: string;
}
interface CartActions {
  add: (item: Item) => void;
  applyCoupon: (coupon: string) => void;
  rename: (name: string) => void;
  toggleTheme: () => void;
}

const start = (): CartState => ({ items: [], coupon: '', user: { name: 'Ada' }, theme: 'dark' });
const totalOf = (items: Item[], coupon: string) => {
  const sum = items.reduce((total, item) => total + item.price, 0);
  return coupon === 'ORBIT10' ? sum * 0.9 : sum;
};

export const COMPONENTS = ['CartBadge', 'Total', 'CouponField', 'UserName', 'ThemeLabel'] as const;
type Name = (typeof COMPONENTS)[number];
const renders = Object.fromEntries(COMPONENTS.map((name) => [name, 0])) as Record<Name, number>;
// How many times a function that computes a value ran: the item count and the total
let computeCalls = 0;
const computed = <Value,>(value: Value): Value => {
  computeCalls += 1;
  return value;
};

type Components = Record<Name, () => JSX.Element>;

/** A component's body: counts that it ran, and draws the value it read. */
function ran(name: Name, value: string | number): JSX.Element {
  renders[name] += 1;
  return <b>{value}</b>;
}

const writesOf = (actions: CartActions) => ({
  'add an item': () => actions.add({ id: 'fuel-cell', price: 40 }),
  'apply coupon ORBIT10': () => actions.applyCoupon('ORBIT10'),
  'rename the user': () => actions.rename('Grace'),
  'toggle the theme': () => actions.toggleTheme(),
  'apply ORBIT10 again (same value)': () => actions.applyCoupon('ORBIT10'),
});

function zustandStore() {
  return create<CartState & CartActions>()((set) => ({
    ...start(),
    add: (item) => set((cart) => ({ items: [...cart.items, item] })),
    applyCoupon: (coupon) => set({ coupon }),
    rename: (name) => set((cart) => ({ user: { ...cart.user, name } })),
    toggleTheme: () => set((cart) => ({ theme: cart.theme === 'dark' ? 'light' : 'dark' })),
  }));
}

// A: Zustand, one selector per field
function zustandWithSelectors() {
  const useCart = zustandStore();
  const components: Components = {
    CartBadge: () =>
      ran(
        'CartBadge',
        useCart((cart) => computed(cart.items.length)),
      ),
    Total: () =>
      ran(
        'Total',
        useCart((cart) => computed(totalOf(cart.items, cart.coupon))),
      ),
    CouponField: () =>
      ran(
        'CouponField',
        useCart((cart) => cart.coupon),
      ),
    UserName: () =>
      ran(
        'UserName',
        useCart((cart) => cart.user.name),
      ),
    ThemeLabel: () =>
      ran(
        'ThemeLabel',
        useCart((cart) => cart.theme),
      ),
  };
  return { components, writes: writesOf(useCart.getState()) };
}

// B: Zustand, the hook called with no selector: the component subscribes to the whole store
function zustandWithoutSelectors() {
  const useCart = zustandStore();
  const components: Components = {
    CartBadge: () => ran('CartBadge', computed(useCart().items.length)),
    Total: () => {
      const cart = useCart();
      return ran('Total', computed(totalOf(cart.items, cart.coupon)));
    },
    CouponField: () => ran('CouponField', useCart().coupon),
    UserName: () => ran('UserName', useCart().user.name),
    ThemeLabel: () => ran('ThemeLabel', useCart().theme),
  };
  return { components, writes: writesOf(useCart.getState()) };
}

// C: Rocket State pods: every field is a pod, and reading it is the subscription
function pods() {
  const cart$ = pod(start());
  const total$ = pod(() => computed(totalOf(cart$.items.get(), cart$.coupon.get())));
  const components: Components = {
    CartBadge: () =>
      ran(
        'CartBadge',
        usePodValue(() => computed(cart$.items.get().length)),
      ),
    Total: () => ran('Total', usePodValue(total$)),
    CouponField: () => ran('CouponField', usePodValue(cart$.coupon)),
    UserName: () => ran('UserName', usePodValue(cart$.user.name)),
    ThemeLabel: () => ran('ThemeLabel', usePodValue(cart$.theme)),
  };
  return {
    components,
    writes: writesOf({
      add: (item) => cart$.items.push(item),
      applyCoupon: (coupon) => cart$.coupon.set(coupon),
      rename: (name) => cart$.user.name.set(name),
      toggleTheme: () => cart$.theme.set((theme) => (theme === 'dark' ? 'light' : 'dark')),
    }),
  };
}

const variants = { A: zustandWithSelectors, B: zustandWithoutSelectors, C: pods };

for (const [variant, build] of Object.entries(variants)) {
  const { components, writes } = build();
  const { CartBadge, Total, CouponField, UserName, ThemeLabel } = components;
  const element = newRoot();
  const root = createRoot(element);
  await act(async () =>
    root.render(
      <main>
        <CartBadge />
        <Total />
        <CouponField />
        <UserName />
        <ThemeLabel />
      </main>,
    ),
  );
  for (const [write, run] of Object.entries(writes)) {
    for (const name of COMPONENTS) renders[name] = 0;
    computeCalls = 0;
    await act(async () => run());
    const ran = COMPONENTS.filter((name) => renders[name] > 0);
    console.log(
      `${variant} | ${write} | ran: ${ran.join(', ') || 'none'} | computeCalls: ${computeCalls}`,
    );
  }
  console.log(`${variant} | screen at the end: ${element.textContent}`);
  await act(async () => root.unmount());
}
