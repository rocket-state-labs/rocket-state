// #region file
// checkout-app.mjs: a checkout whose state is in four libraries, each under a label of its own.
//   Cart     Redux Toolkit    what is being bought
//   Account  Zustand          who is buying, and the payment details (synthetic values)
//   Queries  TanStack Query   the shipping quote, which the server answers late
//   Checkout XState           where the buyer is in the flow, and what each step allows
// A fifth thing, the hand-over to a payment provider, changes no state: it is a broadcast().
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { QueryClient } from '@tanstack/query-core';
import { assign, createActor, fromPromise, setup } from 'xstate';
import { createStore } from 'zustand/vanilla';
import { devtools } from 'zustand/middleware';
import { broadcast, defaultRedactedKeys, rocketStateMcp } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { reportQueryClient } from 'rocket-state/adapters/tanstack-query';
import { xstateInspector } from 'rocket-state/adapters/xstate';
import { zustandReporter } from 'rocket-state/adapters/zustand';

// REDACT=checked adds the key the default list does not know about.
const redact =
  process.env.REDACT === 'checked' ? [...defaultRedactedKeys, 'bankAccount'] : undefined;

if (process.env.NODE_ENV !== 'production') {
  // the session
  rocketStateMcp.enable({ name: 'Orbit Supply checkout', redact });
}

// Cart: Redux Toolkit
const cartSlice = createSlice({
  name: 'cart',
  initialState: { items: /** @type {string[]} */ ([]), total: 0 },
  reducers: {
    itemAdded(state, action) {
      state.items.push(action.payload.sku);
      state.total += action.payload.price;
    },
    cleared: () => ({ items: [], total: 0 }),
  },
});
export const cartStore = configureStore({
  reducer: cartSlice.reducer,
  // a middleware: a hook in the Redux store's pipeline
  middleware: (defaults) => defaults().concat(reduxReporter({ identify: 'Cart' })),
});

// Account: Zustand. The values are synthetic.
export const account = createStore()(
  devtools(
    // a middleware around the Zustand state creator
    zustandReporter({ identify: 'Account' })((set) => ({
      user: null,
      accessToken: null,
      payment: { cardNumber: '', cvc: '', bankAccount: '' },
      signIn: (user, accessToken) => set({ user, accessToken }, false, 'account/signedIn'),
      savePayment: (cardNumber, cvc, bankAccount) =>
        set({ payment: { cardNumber, cvc, bankAccount } }, false, 'account/paymentSaved'),
    })),
  ),
);

// Queries: TanStack Query. The shipping quote takes 800 ms to come back.
export const queryClient = new QueryClient();
reportQueryClient(queryClient, { identify: 'Queries', trackCalls: true });
const quoteKey = ['shippingQuote', '90210'];
const fetchQuote = () =>
  new Promise((resolve) => setTimeout(() => resolve({ days: 3, price: 5 }), 800));

// Checkout: XState. PAY is allowed only once the shipping quote is in the cache.
const checkoutMachine = setup({
  actors: {
    charge: fromPromise(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      return { receipt: 'rc_synthetic_1' };
    }),
  },
  guards: {
    hasItems: ({ event }) => event.total > 0,
    quoteReady: () => queryClient.getQueryData(quoteKey) !== undefined,
  },
}).createMachine({
  id: 'checkout',
  context: { total: 0, receipt: null },
  initial: 'cart',
  states: {
    cart: {
      on: {
        PROCEED: {
          guard: 'hasItems',
          target: 'shipping',
          actions: assign({ total: ({ event }) => event.total }),
        },
      },
    },
    // PAY needs the quote
    shipping: { on: { PAY: { guard: 'quoteReady', target: 'payment' } } },
    payment: {
      entry: ({ context }) => {
        // The hand-over changes no state, so the app says it happened. This order is paid
        // from the bank account.
        const { total } = context;
        const { bankAccount } = account.getState().payment;
        broadcast('payment handed to provider', { total, bankAccount }, 'CheckoutMachine');
      },
      invoke: {
        id: 'charge',
        src: 'charge',
        input: ({ context }) => ({
          total: context.total,
          bankAccount: account.getState().payment.bankAccount,
        }),
        onDone: {
          target: 'paid',
          actions: assign({ receipt: ({ event }) => event.output.receipt }),
        },
        onError: 'declined',
      },
    },
    declined: {},
    paid: { type: 'final' },
  },
});
export const checkout = createActor(checkoutMachine, {
  id: 'checkout',
  // the XState actor's inspect option
  inspect: xstateInspector({ identify: 'Checkout' }),
}).start();
checkout.subscribe((snapshot) => {
  if (snapshot.matches('paid')) cartStore.dispatch(cartSlice.actions.cleared());
});

// #region shopper
// The shopper: signs in, adds an item, goes on, presses Pay too early, then again.
const at = (milliseconds, work) =>
  new Promise((resolve) =>
    setTimeout(() => {
      work();
      resolve(undefined);
    }, milliseconds),
  );
export async function runShopper() {
  const start = Date.now();
  const steps = [
    at(0, () => {
      account.getState().signIn('ada', 'synthetic-token-0001');
      account.getState().savePayment('0000 0000 0000 0000', '000', 'synthetic-account-0001');
    }),
    at(100, () => cartStore.dispatch(cartSlice.actions.itemAdded({ sku: 'fuel-cell', price: 40 }))),
    at(200, () => {
      checkout.send({ type: 'PROCEED', total: cartStore.getState().total });
      void queryClient.prefetchQuery({ queryKey: quoteKey, queryFn: fetchQuote });
    }),
    at(400, () => checkout.send({ type: 'PAY' })), // too early: the quote is not in yet
    at(1300, () => checkout.send({ type: 'PAY' })), // the quote arrived at about 1000 ms
  ];
  await Promise.all(steps);
  return Date.now() - start;
}
// #endregion shopper
// #endregion file
