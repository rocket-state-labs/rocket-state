/**
 * XState's replay on its first page: Check out does nothing, and the agent finds a guard that
 * refused the event. Every result row is what `npx rocket-state mcp` returned for this machine,
 * reported with `xstateInspector()`, in one recorded run: the ids are that run's, and the
 * second session's event is numbered on from the first, as the server numbers it after a reload.
 *
 *     guards: { reachesMinimum: ({ context }) => context.total >= 2500 }, // cents; the cart counts dollars
 *     cart: { on: { CHECKOUT: { guard: 'reachesMinimum', target: 'payment' } } }
 */
import { defineAgentReplay } from '../../hub/replay/defineAgentReplay';

export const XStateAgentReplay = defineAgentReplay({
  library: 'xstate',
  source: 'xstate',
  label: 'Checkout',
  appName: 'Orbit Supply',
  taskName: 'Check out',
  assistant: 'claude',
  assistantName: 'Claude',
  card: {
    screen: { name: 'Checkout page', value: 'Cart, $160' },
    store: { path: 'Checkout.value', value: 'cart' },
  },
  steps: [
    { kind: 'prompt', text: 'Check out does nothing, with $160 in the cart. Why?' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'status',
      detail: '',
      say: ['One actor is connected: ', { code: 'Checkout' }, ', from ', { code: 'xstate' }, '. I keep the cursor and click.'],
    },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Check out"' },
    { kind: 'report', value: 'cart', action: 'CHECKOUT', screen: 'Cart, $160' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, detail: "changes"',
      rows: [
        {
          id: 1492548534004,
          type: 'xstate/Checkout',
          fields: [{ key: 'action', value: '{ type: "CHECKOUT" }' }],
        },
      ],
      say: [
        'The click reached the actor: ',
        { code: 'CHECKOUT' },
        ' was processed, and changed nothing. No state handles it, or a guard said no: ',
        { code: 'handles' },
        ' tells the two apart.',
      ],
    },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'get_event',
      detail: 'id: 1492548534004, include: "value"',
      rows: [
        {
          id: 1492548534004,
          type: 'xstate/Checkout',
          fields: [
            { key: 'value.value', value: '"cart"' },
            { key: 'value.handles', value: '["ADD", "CHECKOUT"]' },
            { key: 'value.context.total', value: '160' },
          ],
        },
      ],
      say: [
        { code: 'cart' },
        ' handles ',
        { code: 'CHECKOUT' },
        ', so its guard refused it. ',
        { code: 'reachesMinimum' },
        ' asks for ',
        { code: 'total >= 2500' },
        ', in cents, and the cart counts dollars: 160.',
      ],
    },
    {
      kind: 'tool',
      server: 'editor',
      call: 'edit',
      detail: 'src/checkoutMachine.ts',
      say: ['The guard now asks for 25 dollars: ', { code: 'context.total >= 25' }, '.'],
    },
    { kind: 'reload' },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Check out"' },
    { kind: 'report', value: 'payment', action: 'CHECKOUT', screen: 'Paying' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, detail: "changes"',
      rows: [
        {
          id: 1492548534008,
          type: 'xstate/Checkout',
          fields: [
            { key: 'action', value: '{ type: "CHECKOUT" }' },
            {
              key: 'changes',
              value:
                'Checkout.value "cart" → "payment", Checkout.handles[0] "ADD" → removed, Checkout.handles[1] "CHECKOUT" → removed, Checkout.tags → ["busy"]',
            },
          ],
        },
      ],
      say: ['Fixed: the same event now takes ', { code: 'cart' }, ' to ', { code: 'payment' }, '.'],
    },
  ],
  caption: {
    title: 'An XState bug the screen cannot show',
    text: 'A guard that refused an event, told apart from a missing transition',
  },
  description:
    'A replay of a coding agent at work on an XState app whose Check out button does nothing. It ' +
    'calls status, which lists the actor Checkout, clicks Check out, and calls wait_for_event: the ' +
    'event xstate/Checkout has the action CHECKOUT and no changes. It calls get_event with the ' +
    'value: the state is cart, handles lists ADD and CHECKOUT, and the total is 160. The agent ' +
    'says that cart handles CHECKOUT, so a guard refused it, and that the guard compares cents with ' +
    'dollars; it edits the guard, clicks again, and the event now takes cart to payment.',
});
