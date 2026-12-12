// narrow-subscription.tsx: which components React renders for each write. Three components each
// read only what they show, each inside a <Profiler>, and the counts are printed after every write.
// Counts, never timings: <Profiler> reports each commit of its subtree.
import { act, Profiler, type ProfilerOnRenderCallback } from 'react';
import { createRoot } from 'react-dom/client';
import { usePodValue } from 'rocket-state/react';
import { addToCart, applyCoupon, cart$, total$ } from './cart.ts';
import { newRoot } from './dom.ts';

const updates = { CartBadge: 0, TotalLabel: 0, CouponField: 0 };
let shopRenders = 0;
const counted =
  (name: keyof typeof updates): ProfilerOnRenderCallback =>
  (_id, phase) => {
    if (phase === 'update') updates[name] += 1;
  };

// #region readers
function CartBadge() {
  const itemCount = usePodValue(() => cart$.items.get().length);
  return <span>{itemCount}</span>;
}
function TotalLabel() {
  const total = usePodValue(total$);
  return <span>${total}</span>;
}
function CouponField() {
  const coupon = usePodValue(cart$.coupon);
  return <span>{coupon === '' ? 'no coupon' : coupon}</span>;
}
// #endregion readers

function Shop() {
  shopRenders += 1;
  return (
    <main>
      <Profiler id="CartBadge" onRender={counted('CartBadge')}>
        <CartBadge />
      </Profiler>
      <Profiler id="TotalLabel" onRender={counted('TotalLabel')}>
        <TotalLabel />
      </Profiler>
      <Profiler id="CouponField" onRender={counted('CouponField')}>
        <CouponField />
      </Profiler>
    </main>
  );
}

/** One line per write: what was written, then the updates so far and Shop's own renders. */
const report = (write: string) =>
  console.log(`${write}: ${JSON.stringify({ ...updates, Shop: shopRenders })}`);

const root = createRoot(newRoot());
await act(async () => root.render(<Shop />));
report('after mount');
await act(async () => addToCart({ id: 'fuel-cell', price: 30 }));
report('addToCart (fuel cell)');
await act(async () => addToCart({ id: 'antenna', price: 20 }));
report('addToCart (antenna)');
await act(async () => applyCoupon('ORBIT10'));
report("applyCoupon('ORBIT10')");
await act(async () => root.unmount());
