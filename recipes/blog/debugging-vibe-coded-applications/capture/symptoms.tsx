// The other side of the fork, and two more faults: small variations of the same shop, one run each
// (an app has one session). The calls are made by the article's capture script, not by a model.
//   reduxMutation     a Redux reducer changes the state in place: the state is right, the screen old
//   textPrice         the price arrives as text: the event shows a wrong value
//   useStateMutation  React's useState given the very same list: no event, until it is copied
//   ownStore          a store of your own, reported with reportStore(), and a broadcast()
import '../domSetup.ts';
import '../devtools.ts';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { applyMiddleware, legacy_createStore as createStore } from 'redux';
import { Provider, useSelector } from 'react-redux';
import { broadcast, reportStore } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { useState } from 'rocket-state/adapters/react';

interface Session {
  call: (tool: string, args?: Record<string, unknown>) => Promise<{ cursor?: string }>;
  settle: (milliseconds?: number) => Promise<void>;
}

const container = document.getElementById('root') as HTMLElement;
const root = createRoot(container);

async function show(page: ReactNode): Promise<void> {
  await act(async () => root.render(page));
}

async function click(label: string): Promise<void> {
  const button = [...container.querySelectorAll('button')].find((candidate) =>
    candidate.textContent?.includes(label),
  ) as HTMLButtonElement;
  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

const printScreen = () => console.log(`screen: ${container.textContent}`);

// #region redux
type CartAction = { type: 'cart/added'; payload: string };
type ShopState = { items: string[] };

function shopReducer(
  state: ShopState = { items: [] },
  action: CartAction | { type: string },
): ShopState {
  if (action.type !== 'cart/added') return state;
  state.items.push((action as CartAction).payload);
  return state;
}
// #endregion redux

export async function reduxMutation(session: Session): Promise<void> {
  const store = createStore(shopReducer, applyMiddleware(reduxReporter({ identify: 'Shop' })));
  function CartCount() {
    const items = useSelector((state: ShopState) => state.items);
    return (
      <>
        <button onClick={() => store.dispatch({ type: 'cart/added', payload: 'fuel-cell' })}>
          Add Fuel cell to cart
        </button>
        <p>Cart ({items.length})</p>
      </>
    );
  }
  await show(
    <Provider store={store}>
      <CartCount />
    </Provider>,
  );
  await session.settle();
  const status = await session.call('status');
  await click('Fuel cell');
  printScreen();
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes' });
}

export async function textPrice(session: Session): Promise<void> {
  // Loaded here, so that the other variations have no Zustand store of their own reporting as "Cart"
  const { cartStore, useCart } = await import('../cartStore.ts');
  function AddButton() {
    const total = useCart((cart) => cart.total);
    return (
      <>
        <button
          // A price that came from a form field or an API as text
          onClick={() =>
            cartStore
              .getState()
              .add({ id: 'fuel-cell', name: 'Fuel cell', price: '40' as unknown as number })
          }
        >
          Add Fuel cell to cart
        </button>
        <p>Total: ${total}</p>
      </>
    );
  }
  await show(<AddButton />);
  await session.settle();
  const status = await session.call('status');
  await click('Fuel cell');
  printScreen();
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes' });
}

export async function useStateMutation(session: Session): Promise<void> {
  function BuggyCart() {
    const [items, setItems] = useState<string[]>([], { identify: 'Cart (mutating)' });
    return (
      <>
        <button
          onClick={() => {
            items.push('fuel-cell');
            setItems(items);
          }}
        >
          Add Fuel cell (mutates)
        </button>
        <p>Buggy cart: {items.length}</p>
      </>
    );
  }
  function FixedCart() {
    const [items, setItems] = useState<string[]>([], { identify: 'Cart (copying)' });
    return (
      <>
        <button onClick={() => setItems([...items, 'fuel-cell'])}>Add Fuel cell (copies)</button>
        <p>Fixed cart: {items.length}</p>
      </>
    );
  }
  await show(
    <>
      <BuggyCart />
      <FixedCart />
    </>,
  );
  await session.settle();
  const status = await session.call('status');
  await click('(mutates)');
  printScreen();
  await session.call('wait_for_event', {
    since: status.cursor,
    detail: 'changes',
    timeoutMs: 1500,
  });
  await click('(copies)');
  printScreen();
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes' });
}

export async function ownStore(session: Session): Promise<void> {
  // A store a project might write for itself: a plain object with a list of listeners
  const listeners = new Set<() => void>();
  let snapshot = { items: [] as string[] };
  const cartBox = {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    add(item: string) {
      snapshot = { items: [...snapshot.items, item] };
      listeners.forEach((listener) => listener());
    },
  };
  // #region own-store
  reportStore(cartBox.subscribe, cartBox.getSnapshot, { identify: 'Cart' });
  // #endregion own-store
  await session.settle();
  const status = await session.call('status');
  cartBox.add('fuel-cell');
  // The shopper clicks "Pay", which leaves for the payment page and changes no state
  broadcast('checkout started', { items: 1 }, 'PayButton');
  await session.settle();
  await session.call('wait_for_event', { since: status.cursor, detail: 'changes', settleMs: 200 });
}
