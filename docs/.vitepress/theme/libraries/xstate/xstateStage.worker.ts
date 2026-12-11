/**
 * The live stage of XState's pages: the checkout machine (`checkoutMachine.ts`), its actor made
 * with the real `xstateInspector()` as its `inspect` option, and a session of its own
 * (`runStage`). Every button sends the actor an event; what the session sent and what an agent
 * reads of it are drawn by the page, and the machine by `XStateStage.vue`.
 *
 * Its code is the code the setup page shows: keep the two alike.
 */
import { createActor } from 'xstate';
import { xstateInspector } from 'rocket-state/adapters/xstate';
import { runStage } from '../../hub/stage/runStage';
import { checkoutMachine } from './checkoutMachine';

const GOOD_CARD = { card: '4242', paymentToken: 'tok_4f9c2e71' };
/** A card the charge refuses: its promise rejects, and the machine goes to `declined`. */
const DECLINED_CARD = { card: '0002', paymentToken: 'tok_9b13d0c5' };

runStage({
  sessionName: 'Orbit Supply',
  createApp(showView) {
    const inspect = xstateInspector({ identify: 'Checkout' });
    const checkout = createActor(checkoutMachine, { id: 'checkout', inspect });
    const subscription = checkout.subscribe(showView);
    checkout.start();

    const events: Record<string, Parameters<typeof checkout.send>[0]> = {
      fuel: { type: 'ADD', item: 'fuel-cell', price: 40 },
      shield: { type: 'ADD', item: 'heat-shield', price: 120 },
      checkout: { type: 'CHECKOUT', ...GOOD_CARD },
      declined: { type: 'CHECKOUT', ...DECLINED_CARD },
      cancel: { type: 'CANCEL' },
      clear: { type: 'CLEAR' },
    };

    return {
      controls: [
        { id: 'fuel', label: 'Add a fuel cell', note: 'ADD, $40' },
        { id: 'shield', label: 'Add a heat shield', note: 'ADD, $120' },
        { id: 'checkout', label: 'Check out', note: 'CHECKOUT, if the guard lets it' },
        { id: 'declined', label: 'Check out, card 0002', note: 'CHECKOUT, the charge fails' },
        { id: 'cancel', label: 'Cancel', note: 'CANCEL, only payment handles it' },
        { id: 'clear', label: 'Empty the cart', note: 'CLEAR' },
      ],
      readView() {
        const { context } = checkout.getSnapshot();
        return [
          { name: 'Cart', value: context.items.length === 0 ? 'empty' : context.items.join(', ') },
          { name: 'Total', value: `$${context.total}` },
          { name: 'Card', value: context.card ?? 'none yet' },
          { name: 'Receipt', value: context.receipt ?? 'none' },
        ];
      },
      act(controlId) {
        const event = events[controlId];
        if (event !== undefined) {
          checkout.send(event);
        }
      },
      stop() {
        subscription.unsubscribe();
        inspect.stopReporting();
        checkout.stop();
      },
    };
  },
});
