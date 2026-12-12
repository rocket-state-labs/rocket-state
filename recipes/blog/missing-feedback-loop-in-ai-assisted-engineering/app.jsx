// app.jsx: Orbit Supply, a small parts shop made for this article. One store (Zustand), one
// screen. Four faults can be switched on; with none on, the app is correct.
//   lateAnswer  : a slow search answer for an old query overwrites the newer query's results
//   staleCopy   : the cart line copies the quantity into its own state when it first renders
//   outsideStore: the coupon is kept in a small store of its own, which nothing reports
//   notWired    : the Remove button's handler returns the function instead of calling it
// outsideStoreReported is outsideStore with that coupon store reported: one call.
import React, { useState } from 'react';
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { reportStore } from 'rocket-state/adapters';
import { zustandReporter } from 'rocket-state/adapters/zustand';

// The server's answers. "ro" is slow and "roc" is fast, so the old answer arrives last.
const PARTS = { ro: ['rocket', 'rotor', 'rod end'], roc: ['rocket', 'rocket nozzle'] };
const DELAY = { ro: 400, roc: 100 };
const fetchParts = (query) =>
  new Promise((resolve) => setTimeout(() => resolve(PARTS[query] ?? []), DELAY[query] ?? 50));

export function createShop(faults = new Set()) {
  // The outsideStore faults keep the coupon outside the Zustand store, in a store of its own
  let couponSnapshot = { percent: 0 };
  const couponListeners = new Set();
  const couponStore = {
    subscribe: (listener) => (
      couponListeners.add(listener),
      () => couponListeners.delete(listener)
    ),
    getSnapshot: () => couponSnapshot,
    set: (percent) => {
      couponSnapshot = { percent };
      couponListeners.forEach((listener) => listener());
    },
  };
  // The one call that makes the coupon observable: tell the session about its store
  function connectCoupon() {
    // #region report
    reportStore(couponStore.subscribe, couponStore.getSnapshot, { identify: 'Coupon' });
    // #endregion report
  }
  if (faults.has('outsideStoreReported')) connectCoupon();
  const outside = faults.has('outsideStore') || faults.has('outsideStoreReported');

  const useShop = create()(
    devtools(
      zustandReporter({ identify: 'Shop' })((set, get) => ({
        query: '',
        results: [],
        items: [{ id: 'fuel-cell', price: 40, qty: 1 }],
        couponPercent: 0,
        applyCoupon: () => set({ couponPercent: 15 }, false, 'coupon/applied'),
        setQuery: (query) => set({ query }, false, 'search/typed'),
        loadResults: async (query) => {
          const results = await fetchParts(query);
          // The patch for lateAnswer: ignore an answer for a query that is no longer the current one
          if (!faults.has('lateAnswer') && get().query !== query) return;
          set({ results }, false, { type: 'search/resultsLoaded', forQuery: query });
        },
        addOne: (id) =>
          set(
            (shop) => ({
              items: shop.items.map((item) =>
                item.id === id ? { ...item, qty: item.qty + 1 } : item,
              ),
            }),
            false,
            'cart/qtyAdded',
          ),
        remove: (id) =>
          set(
            (shop) => ({ items: shop.items.filter((item) => item.id !== id) }),
            false,
            'cart/removed',
          ),
      })),
    ),
  );

  /** The coupon where the outsideStore faults keep it: the total reads it, the click writes it. */
  function useOutsideCoupon() {
    // #region coupon
    const percent = couponStore.getSnapshot().percent; // the total reads it while rendering
    const applyCoupon = () => couponStore.set(15); // the click writes it
    // #endregion coupon
    return { percent, applyCoupon };
  }

  /** The coupon in the store the page subscribes to: the fix. */
  function useStoredCoupon() {
    const percent = useShop((shop) => shop.couponPercent);
    const applyCoupon = useShop((shop) => shop.applyCoupon);
    return { percent, applyCoupon };
  }

  const useCoupon = outside ? useOutsideCoupon : useStoredCoupon;

  function CartLine({ item }) {
    const { addOne, remove } = useShop.getState();
    const copiedQty = useState(item.qty)[0]; // the staleCopy fault reads this copy
    const shownQty = faults.has('staleCopy') ? copiedQty : item.qty;
    const onRemove = () => remove(item.id);
    return (
      <p>
        {item.id} x{shownQty}
        <button onClick={() => addOne(item.id)}>Add one</button>
        <button onClick={faults.has('notWired') ? () => onRemove : onRemove}>Remove</button>
      </p>
    );
  }

  function Shop() {
    const { query, results, items, setQuery, loadResults } = useShop();
    const { percent, applyCoupon } = useCoupon();
    const gross = items.reduce((sum, item) => sum + item.price * item.qty, 0);
    const total = gross * (1 - percent / 100);
    const onChange = (event) => {
      setQuery(event.target.value);
      loadResults(event.target.value);
    };
    return (
      <div>
        <input value={query} onChange={onChange} />
        <ul>
          {results.map((part) => (
            <li key={part}>{part}</li>
          ))}
        </ul>
        {items.map((item) => (
          <CartLine key={item.id} item={item} />
        ))}
        <p>Total: ${total}</p>
        <button onClick={applyCoupon}>Apply LAUNCH15</button>
      </div>
    );
  }

  return { useShop, Shop, connectCoupon };
}
