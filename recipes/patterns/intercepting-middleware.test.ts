import { afterEach, describe, expect, it, vi } from 'vitest';
import { restorePods } from 'rocket-state';
import { reducerPod } from 'rocket-state/reducer';
import { interceptDispatch, thunks, type Interceptor, type Thunk } from './intercepting-middleware';

interface Bank {
  balance: number;
}
type BankAction = { type: 'deposit'; amount: number } | { type: 'withdraw'; amount: number };

function createBank() {
  return reducerPod(
    (state: Bank, action: BankAction): Bank => ({
      balance: state.balance + (action.type === 'deposit' ? action.amount : -action.amount),
    }),
    { balance: 100 },
  );
}

describe('middleware in front of the reducer', () => {
  afterEach(() => {
    vi.useRealTimers();
    restorePods();
  });

  it('stops an action', () => {
    const bank$ = createBank();
    const noOverdraft: Interceptor<Bank, BankAction> = (action, next, api) => {
      if (action.type === 'withdraw' && action.amount > api.getState().balance) {
        return;
      }
      next(action);
    };
    const dispatch = interceptDispatch(bank$, noOverdraft);

    dispatch({ type: 'withdraw', amount: 500 });
    dispatch({ type: 'withdraw', amount: 30 });

    expect(bank$.balance.get()).toBe(70);
  });

  it('transforms an action, and runs interceptors in the order given', () => {
    const bank$ = createBank();
    const order: string[] = [];
    const fee: Interceptor<Bank, BankAction> = (action, next) => {
      order.push('fee');
      next(action.type === 'withdraw' ? { ...action, amount: action.amount + 1 } : action);
    };
    const log: Interceptor<Bank, BankAction> = (action, next) => {
      order.push(`log ${action.amount}`);
      next(action);
    };

    interceptDispatch(bank$, fee, log)({ type: 'withdraw', amount: 10 });

    expect(order).toEqual(['fee', 'log 11']);
    expect(bank$.balance.get()).toBe(89);
  });

  it('delays an action', () => {
    vi.useFakeTimers();
    const bank$ = createBank();
    const settleLater: Interceptor<Bank, BankAction> = (action, next) =>
      void setTimeout(() => next(action), 1000);
    const dispatch = interceptDispatch(bank$, settleLater);

    dispatch({ type: 'deposit', amount: 50 });
    expect(bank$.balance.get()).toBe(100);

    vi.advanceTimersByTime(1000);
    expect(bank$.balance.get()).toBe(150);
  });

  it('runs a thunk, which dispatches through the chain again', () => {
    const bank$ = createBank();
    const dispatch = interceptDispatch<Bank, BankAction | Thunk<Bank, BankAction>>(
      bank$ as never,
      thunks(),
    );
    const moveAll: Thunk<Bank, BankAction> = (api) => {
      api.dispatch({ type: 'withdraw', amount: api.getState().balance });
      api.dispatch({ type: 'deposit', amount: 5 });
    };

    dispatch(moveAll);

    expect(bank$.balance.get()).toBe(5);
  });
});
