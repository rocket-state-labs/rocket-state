// app.ts: the entry. Two satellites stand in for the screen: each re-runs when what it reads changes.
import { satellite } from 'rocket-state';
import { enableAgentSession } from './dev.ts';
import { itemCount$, totalCents$ } from './cart/state.ts';

enableAgentSession();

satellite(() => console.log(`badge: Cart (${itemCount$.get()})`), { identify: 'Cart badge' });
satellite(() => console.log(`total: ${(totalCents$.get() / 100).toFixed(2)}`), {
  identify: 'Cart total label',
});
