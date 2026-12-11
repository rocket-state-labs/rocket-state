// #region snippet
import { assign, createActor, setup } from 'xstate';
import { xstateInspector } from 'rocket-state/adapters/xstate';

const cartMachine = setup({
  types: {} as {
    context: { items: string[] };
    events: { type: 'ADD'; item: string };
  },
}).createMachine({
  context: { items: [] },
  on: {
    ADD: {
      actions: assign({
        items: ({ context, event }) => [...context.items, event.item],
      }),
    },
  },
});

export const cart = createActor(cartMachine, {
  inspect: xstateInspector({ identify: 'Cart' }),
}).start();
// #endregion snippet
