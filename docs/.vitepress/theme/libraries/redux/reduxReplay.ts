/**
 * Redux's replay on its first page: the cart badge stays at 0, and the agent finds a reducer
 * that changed the state in place. Every result row is what `npx rocket-state mcp` returned
 * for this store (a plain Redux store, `combineReducers`, the reducer below pushing into its
 * list) in one recorded run: the ids are that run's, and the second session's event is
 * numbered on from the first, as the server numbers it after a reload.
 *
 *     function cart(state = { items: [], count: 0 }, action) {
 *       if (action.type === 'cart/added') { state.items.push(action.payload); state.count += 1; }
 *       return state;
 *     }
 */
import { defineAgentReplay } from '../../hub/replay/defineAgentReplay';

export const ReduxAgentReplay = defineAgentReplay({
  library: 'redux',
  source: 'redux',
  label: 'Shop',
  appName: 'Orbit Supply',
  taskName: 'Cart badge',
  assistant: 'claude',
  assistantName: 'Claude',
  card: {
    screen: { name: 'Cart badge', value: '0' },
    store: { path: 'Shop.cart.count', value: '0' },
  },
  steps: [
    { kind: 'prompt', text: 'The cart badge stays at 0 after Add to cart. Why?' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'status',
      detail: '',
      say: ['One store is connected: ', { code: 'Shop' }, ', from ', { code: 'redux' }, '. I keep the cursor and click.'],
    },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Add to cart"' },
    { kind: 'report', value: '1', action: 'cart/added', flag: 'changedInPlace', screen: '0' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, detail: "changes"',
      rows: [
        {
          id: 33059640647002,
          type: 'redux/Shop',
          fields: [
            { key: 'action', value: '{ type: "cart/added", payload: "fuel-cell" }' },
            { key: 'changedInPlace', value: 'true' },
            { key: 'changes', value: 'Shop.cart.items[0] → "fuel-cell", Shop.cart.count 0 → 1' },
          ],
        },
      ],
      say: [
        'The click reached the store: ',
        { code: 'cart/added' },
        ' set ',
        { code: 'Shop.cart.count' },
        ' to 1. But it is ',
        { code: 'changedInPlace' },
        ': the reducer changed the state object itself, so ',
        { code: 'useSelector' },
        ' saw the same object and the badge never rendered again.',
      ],
    },
    {
      kind: 'tool',
      server: 'editor',
      call: 'edit',
      detail: 'src/store/cart.ts',
      say: ['The reducer now returns a new cart: ', { code: '{ items: [...state.items, item], count: state.count + 1 }' }, '.'],
    },
    { kind: 'reload' },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Add to cart"' },
    { kind: 'report', value: '1', action: 'cart/added', screen: '1' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, detail: "changes"',
      rows: [
        {
          id: 33059640647004,
          type: 'redux/Shop',
          fields: [
            { key: 'action', value: '{ type: "cart/added", payload: "fuel-cell" }' },
            { key: 'changes', value: 'Shop.cart.items[0] → "fuel-cell", Shop.cart.count 0 → 1' },
          ],
        },
      ],
      say: ['Fixed: the same action, no longer changed in place, and the badge shows 1.'],
    },
  ],
  caption: {
    title: 'A Redux bug the screen cannot show',
    text: 'A reducer that changed the state in place, found from one event',
  },
  description:
    'A replay of a coding agent at work on a Redux app whose cart badge stays at 0. It calls ' +
    'status, which lists the store Shop, clicks Add to cart, and calls wait_for_event: the event ' +
    'redux/Shop has the action cart/added, Shop.cart.count going from 0 to 1, and changedInPlace. ' +
    'The agent says the reducer changed the state in place, so useSelector saw the same object; ' +
    'it edits the reducer to return a new cart, clicks again, and the event no longer has ' +
    'changedInPlace and the badge shows 1.',
});
