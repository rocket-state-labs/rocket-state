import { describe, it, expect, vi, afterEach } from 'vitest';
import { configureStore, createSlice, type UnknownAction } from '@reduxjs/toolkit';
import { rocketStateMcp } from '../src/adapters';
import { reportReduxStore } from '../src/adapters/redux';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

const counterReducer = (count = 0, action: UnknownAction) =>
  action.type === 'counter/increased' ? count + 1 : count;

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

describe('reportReduxStore, for a Redux Toolkit store', () => {
  it('reports the state of every slice as one state, after every change', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cartSlice = createSlice({
      name: 'cart',
      initialState: { items: [] as string[] },
      reducers: {
        added: (cart, action: { payload: string }) => void cart.items.push(action.payload),
      },
    });
    const store = configureStore({ reducer: { cart: cartSlice.reducer, count: counterReducer } });
    stops.push(reportReduxStore(store, { identify: 'Shop' }));
    store.dispatch(cartSlice.actions.added('tea'));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.value)).toEqual([
      { cart: { items: [] }, count: 0 },
      { cart: { items: ['tea'] }, count: 0 },
    ]);
  });
});
