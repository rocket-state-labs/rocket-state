/**
 * Zustand's replay on its first page: a fuel cell added as the app opens is gone a moment
 * later, and the agent finds that the hydration of `persist` wrote the saved cart over it.
 * Every result row is what `npx rocket-state mcp` returned for this store in one recorded run:
 * the ids are that run's, and the second session's events are numbered on from the first, as
 * the server numbers them after a reload. The store, with storage that answers later, as
 * React Native's `AsyncStorage` does:
 *
 *     const useCart = create<Cart>()(devtools(persist(zustandReporter({ identify: 'Cart' })((set) => ({
 *       items: [],
 *       add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
 *     })), { name: 'cart', storage: createJSONStorage(() => AsyncStorage) })));
 */
import { defineAgentReplay } from '../../hub/replay/defineAgentReplay';

export const ZustandAgentReplay = defineAgentReplay({
  library: 'zustand',
  source: 'zustand',
  label: 'Cart',
  appName: 'Orbit Supply',
  taskName: 'Lost item',
  assistant: 'claude',
  assistantName: 'Claude',
  card: {
    screen: { name: 'Cart', value: 'empty' },
    store: { path: 'Cart.items', value: '[]' },
  },
  steps: [
    { kind: 'prompt', text: 'A fuel cell added as the app opens is gone a moment later. Why?' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'status',
      detail: '',
      say: ['One store is connected: ', { code: 'Cart' }, ', from ', { code: 'zustand' }, '. I keep the cursor and add as the app opens.'],
    },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Add a fuel cell"' },
    { kind: 'report', value: '["fuel-cell"]', action: 'cart/add', screen: 'fuel cell' },
    { kind: 'pause', milliseconds: 500 },
    { kind: 'report', value: '["antenna"]', action: 'origin: persist', screen: 'antenna' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, detail: "changes"',
      rows: [
        {
          id: 9727181292002,
          type: 'zustand/Cart',
          fields: [
            { key: 'action', value: '{ type: "cart/add" }' },
            { key: 'changes', value: 'Cart.items[0] → "fuel-cell"' },
          ],
        },
        {
          id: 9727181292003,
          type: 'zustand/Cart',
          fields: [
            { key: 'origin', value: '"persist"' },
            { key: 'changes', value: 'Cart.items[0] "fuel-cell" → "antenna"' },
          ],
        },
      ],
      say: [
        'The click worked: ',
        { code: 'cart/add' },
        ' put the fuel cell in the cart. Then a change with ',
        { code: 'origin: "persist"' },
        ' wrote the saved cart over it: storage answered after the click, and the hydration replaced the items.',
      ],
    },
    {
      kind: 'tool',
      server: 'editor',
      call: 'edit',
      detail: 'src/store/cart.ts',
      say: ['Add to cart now waits for the hydration: it is enabled from ', { code: 'useCart.persist.onFinishHydration()' }, ' on.'],
    },
    { kind: 'reload' },
    { kind: 'report', value: '["antenna"]', action: 'origin: persist', screen: 'antenna' },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Add a fuel cell"' },
    { kind: 'report', value: '["antenna", "fuel-cell"]', action: 'cart/add', screen: 'antenna, fuel cell' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, detail: "changes"',
      rows: [
        {
          id: 9727181292005,
          type: 'zustand/Cart',
          fields: [
            { key: 'origin', value: '"persist"' },
            { key: 'changes', value: 'Cart.items[0] → "antenna"' },
          ],
        },
        {
          id: 9727181292006,
          type: 'zustand/Cart',
          fields: [
            { key: 'action', value: '{ type: "cart/add" }' },
            { key: 'changes', value: 'Cart.items[1] → "fuel-cell"' },
          ],
        },
      ],
      say: ['Fixed: the hydration lands first, and ', { code: 'cart/add' }, ' adds to what it restored.'],
    },
  ],
  caption: {
    title: 'A Zustand bug no screenshot explains',
    text: 'A hydration that wrote over a click, found from two events',
  },
  description:
    'A replay of a coding agent at work on a Zustand app whose fuel cell, added as the app ' +
    'opens, disappears. It calls status, which lists the store Cart, clicks Add a fuel cell, and ' +
    'calls wait_for_event: the event zustand/Cart with the action cart/add put the fuel cell in ' +
    'Cart.items, and the next event, with the origin persist, changed Cart.items[0] from ' +
    'fuel-cell to antenna. The agent says the hydration of the persist middleware wrote the ' +
    'saved cart over the click; it makes the button wait for the hydration, clicks again, and the ' +
    'hydration comes first, with cart/add adding the fuel cell after the antenna.',
});
