// cart.test.mjs: three kinds of check, run with `node --test`. No Rocket State is involved.
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cart } from './cart.mjs';

const fuelCell = { id: 'fuel-cell', priceCents: 4000 };
const antenna = { id: 'antenna', priceCents: 2500 };

beforeEach(() => cart.setState(cart.getInitialState(), true));

// 1. The baseline: what the cart did before the change, step by step. Written down before the change.
// #region baseline
describe('baseline: add, add, remove', () => {
  it('keeps the totals it always had', () => {
    const totals = [];
    cart.getState().add(fuelCell);
    totals.push(cart.getState().total);
    cart.getState().add(antenna);
    totals.push(cart.getState().total);
    cart.getState().remove('antenna');
    totals.push(cart.getState().total);
    assert.deepEqual(totals, [4000, 6500, 4000]);
  });
});
// #endregion baseline

// 2. The acceptance criterion of the new feature: ORBIT10 takes 10% off.
describe('coupon ORBIT10', () => {
  it('takes 10% off a 40.00 cart', () => {
    cart.getState().add(fuelCell);
    cart.getState().applyCoupon('ORBIT10');
    assert.equal(cart.getState().total, 3600);
  });
});

// 3. The invariant: whatever the user does, in any order, the total is the items' prices less the coupon.
// #region expected
function expectedTotal({ items, coupon }) {
  const subtotal = items.reduce((sum, item) => sum + item.priceCents, 0);
  return Math.round((subtotal * (coupon === 'ORBIT10' ? 90 : 100)) / 100);
}
// #endregion expected

const userActions = {
  'add fuel-cell': (state) => state.add(fuelCell),
  'add antenna': (state) => state.add(antenna),
  'remove fuel-cell': (state) => state.remove('fuel-cell'),
  'remove antenna': (state) => state.remove('antenna'),
  // A feature that does not exist yet is skipped, so this file also runs before the change.
  'apply ORBIT10': (state) => state.applyCoupon?.('ORBIT10'),
};

function* everySequence(names, length) {
  if (length === 0) return yield [];
  for (const sequence of everySequence(names, length - 1)) {
    for (const name of names) yield [...sequence, name];
  }
}

describe('invariant: total = price of the items, less the coupon', () => {
  it('holds after every step of every sequence of up to four actions', (test) => {
    const names = Object.keys(userActions);
    test.diagnostic(`actions, in the order they are tried: ${names.join(', ')}`);
    let sequencesChecked = 0;
    for (let length = 1; length <= 4; length += 1) {
      for (const sequence of everySequence(names, length)) {
        cart.setState(cart.getInitialState(), true);
        const done = [];
        for (const name of sequence) {
          userActions[name](cart.getState());
          done.push(name);
          const state = cart.getState();
          // #region check
          assert.equal(
            state.total,
            expectedTotal(state),
            `after [${done.join(', ')}] the total is ${state.total}, expected ${expectedTotal(state)}`,
          );
          // #endregion check
        }
        sequencesChecked += 1;
      }
    }
    test.diagnostic(`sequences checked: ${sequencesChecked}`);
  });
});
