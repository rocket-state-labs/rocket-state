// checkout.test.mjs: the transition the agent expected, written down as a test. `initialTransition`
// and `transition` are pure: no actor, no timer, no session.
//   node --test checkout.test.mjs                                        (the original machine)
//   MACHINE=./checkout-machine-fixed.mjs node --test checkout.test.mjs   (the fixed one)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialTransition, transition } from 'xstate';

// Either machine: typed as any machine, so the test's events need no types of their own
const { checkoutMachine } = /** @type {{ checkoutMachine: import('xstate').AnyStateMachine }} */ (
  await import(process.env.MACHINE ?? './checkout-machine.mjs')
);

// #region test
function pendingOrderOf40Dollars() {
  let [snapshot] = initialTransition(checkoutMachine);
  [snapshot] = transition(checkoutMachine, snapshot, { type: 'ADD', item: 'fuel-cell', price: 40 });
  [snapshot] = transition(checkoutMachine, snapshot, { type: 'CHECKOUT' });
  return snapshot;
}

test('a payment in full, in cents, confirms the order', () => {
  const [snapshot] = transition(checkoutMachine, pendingOrderOf40Dollars(), {
    type: 'PAYMENT_SUCCEEDED',
    amountPaid: 4000,
  });
  assert.equal(snapshot.value, 'confirmed');
});
// #endregion test

test('a payment short of the total leaves the order pending', () => {
  const [snapshot] = transition(checkoutMachine, pendingOrderOf40Dollars(), {
    type: 'PAYMENT_SUCCEEDED',
    amountPaid: 2000,
  });
  assert.equal(snapshot.value, 'pending');
});
