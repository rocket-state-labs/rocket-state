// cart/CartBadge.tsx: only the number is a <Satellite>, so only the number renders again.
import { Satellite } from 'rocket-state/react';
import { itemCount$ } from './state.ts';

// #region badge
export function CartBadge() {
  return (
    <span>
      Cart (<Satellite identify="Cart badge">{itemCount$}</Satellite>)
    </span>
  );
}
// #endregion badge
