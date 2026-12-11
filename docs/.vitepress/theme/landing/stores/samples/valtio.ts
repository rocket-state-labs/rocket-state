// #region snippet
import { proxy } from 'valtio';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

export const cart = proxy({
  items: [] as string[],
  coupon: null as string | null,
});

reportValtioProxy(cart, { identify: 'Cart' });
// #endregion snippet
