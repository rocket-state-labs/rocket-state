/**
 * The live stage of Redux's pages: a Redux Toolkit store, the real `reduxReporter()` as its
 * last middleware, and a session of its own (`runStage`). Every button dispatches to the
 * store; what the session sent and what an agent reads of it are drawn by the page.
 *
 * Its code is the code the setup page shows: keep the two alike.
 */
import { configureStore, createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { runStage } from '../../hub/stage/runStage';

interface Product {
  id: string;
  name: string;
  price?: { amount: number };
}

const FUEL_CELL: Product = { id: 'fuel-cell', name: 'Fuel cell', price: { amount: 40 } };
const HEAT_SHIELD: Product = { id: 'heat-shield', name: 'Heat shield', price: { amount: 120 } };
/** A product the catalogue lists before it has a price: its reducer throws. */
const MYSTERY_CRATE: Product = { id: 'mystery-crate', name: 'Mystery crate' };

/** How long the coupon's request takes, so that its two actions arrive apart. */
const COUPON_ANSWER_MILLISECONDS = 900;

const applyCoupon = createAsyncThunk('coupon/apply', async (code: string) => {
  await new Promise((resolve) => setTimeout(resolve, COUPON_ANSWER_MILLISECONDS));
  return { code, percentOff: 10 };
});

const cart = createSlice({
  name: 'cart',
  initialState: { items: [] as string[], total: 0, coupon: null as string | null, percentOff: 0 },
  reducers: {
    added(state, action: PayloadAction<Product>) {
      state.items.push(action.payload.id);
      // (`price` is missing on the mystery crate: this line throws for it)
      state.total += (action.payload.price as { amount: number }).amount;
    },
    viewed() {
      // Nothing changes: the action is still reported
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(applyCoupon.pending, (state, action) => {
        state.coupon = `${action.meta.arg} (checking)`;
      })
      .addCase(applyCoupon.fulfilled, (state, action) => {
        state.coupon = action.payload.code;
        state.percentOff = action.payload.percentOff;
      });
  },
});

const session = createSlice({
  name: 'session',
  initialState: { user: null as string | null, accessToken: null as string | null },
  reducers: {
    signedIn(state, action: PayloadAction<{ user: string; accessToken: string }>) {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
    },
  },
});

type ShopState = { cart: ReturnType<typeof cart.reducer>; session: ReturnType<typeof session.reducer> };

const selectItemCount = (state: ShopState) => state.cart.items.length;
const selectAmountDue = (state: ShopState) =>
  Math.round(state.cart.total * (1 - state.cart.percentOff / 100));

runStage({
  sessionName: 'Orbit Supply',
  createApp(showView) {
    const reporter = reduxReporter({
      identify: 'Shop',
      selectors: { itemCount: selectItemCount, amountDue: selectAmountDue },
    });
    const store = configureStore({
      reducer: { cart: cart.reducer, session: session.reducer },
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(reporter),
    });
    const unsubscribe = store.subscribe(showView);

    const actions: Record<string, () => unknown> = {
      fuel: () => store.dispatch(cart.actions.added(FUEL_CELL)),
      shield: () => store.dispatch(cart.actions.added(HEAT_SHIELD)),
      coupon: () => store.dispatch(applyCoupon('ORBIT10')),
      signIn: () =>
        store.dispatch(session.actions.signedIn({ user: 'ada', accessToken: 'tok_4f9c2e71' })),
      crate: () => store.dispatch(cart.actions.added(MYSTERY_CRATE)),
      look: () => store.dispatch(cart.actions.viewed()),
    };

    return {
      controls: [
        { id: 'fuel', label: 'Add a fuel cell', note: 'cart/added' },
        { id: 'shield', label: 'Add a heat shield', note: 'cart/added' },
        { id: 'coupon', label: 'Apply ORBIT10', note: 'createAsyncThunk' },
        { id: 'signIn', label: 'Sign in', note: 'session/signedIn, with a token' },
        { id: 'look', label: 'Look at the cart', note: 'cart/viewed, changes nothing' },
        { id: 'crate', label: 'Add the mystery crate', note: 'its reducer throws', tone: 'throws' },
      ],
      readView() {
        const state = store.getState();
        return [
          { name: 'Cart', value: state.cart.items.length === 0 ? 'empty' : state.cart.items.join(', ') },
          { name: 'Amount due', value: `$${selectAmountDue(state)}` },
          { name: 'Coupon', value: state.cart.coupon ?? 'none' },
          { name: 'Signed in', value: state.session.user ?? 'no' },
        ];
      },
      act(controlId) {
        return actions[controlId]?.();
      },
      stop() {
        unsubscribe();
        reporter.stopReporting();
      },
    };
  },
});
