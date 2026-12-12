// static-reading.mjs: what the code alone says. Run the reducer on its own initial state, as a
// reader of the file would work it out by hand.
import { cart } from './cart-slice.mjs';

const initial = cart.reducer(undefined, { type: 'init' });
const after = cart.reducer(initial, cart.actions.added({ id: 'fuel-cell', price: 40 }));
console.log('initial state :', JSON.stringify(initial));
console.log('after added   :', JSON.stringify(after));
console.log('inferred total:', after.total);
