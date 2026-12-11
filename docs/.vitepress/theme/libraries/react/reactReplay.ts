/**
 * The replay on React hooks' first page: closing the cart drawer empties the cart, and the agent
 * finds a reducer whose `drawerClosed` falls back to the initial state. Every result row is what
 * `npx rocket-state mcp` returned for this app (one `useReducer` labelled `Shop`, in React 19.3's
 * development build, the close button a component of its own) in one recorded run: the ids are
 * that run's, and the second session's event is numbered on from the first, as the server
 * numbers it after a reload.
 *
 *     function shopReducer(state, action) {
 *       switch (action.type) {
 *         case 'added': return { ...state, items: [...state.items, action.item] };
 *         case 'drawerOpened': return { ...state, isDrawerOpen: true };
 *         default: return initialShop;
 *       }
 *     }
 *     <DrawerHeader onClose={() => dispatch({ type: 'drawerClosed' })} />
 */
import { defineAgentReplay } from '../../hub/replay/defineAgentReplay';

export const ReactAgentReplay = defineAgentReplay({
  library: 'react',
  source: 'useReducer',
  label: 'Shop',
  appName: 'Orbit Supply',
  taskName: 'Cart drawer',
  assistant: 'claude',
  assistantName: 'Claude',
  card: {
    screen: { name: 'Cart', value: '1 item' },
    store: { path: 'Shop.items', value: '["fuel-cell"]' },
  },
  steps: [
    { kind: 'prompt', text: 'Closing the cart drawer empties my cart. Why?' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'status',
      detail: '',
      say: [
        'One hook is connected: ',
        { code: 'Shop' },
        ', a ',
        { code: 'useReducer' },
        '. The cart holds a fuel cell. I keep the cursor and close the drawer.',
      ],
    },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Close"' },
    { kind: 'report', value: '[]', action: 'drawerClosed', origin: 'DrawerHeader', screen: 'empty' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, detail: "changes"',
      rows: [
        {
          id: 31330046378004,
          type: 'useReducer/Shop',
          fields: [
            { key: 'origin', value: 'DrawerHeader' },
            { key: 'action', value: '{ type: "drawerClosed" }' },
            {
              key: 'changes',
              value: 'Shop.items[0] "fuel-cell" → removed, Shop.isDrawerOpen true → false',
            },
          ],
        },
      ],
      say: [
        { code: 'DrawerHeader' },
        ' dispatched ',
        { code: 'drawerClosed' },
        ', and that one action emptied ',
        { code: 'Shop.items' },
        '. The reducer has no case for it: its ',
        { code: 'default' },
        ' returns the initial state.',
      ],
    },
    {
      kind: 'tool',
      server: 'editor',
      call: 'edit',
      detail: 'src/shopReducer.ts',
      say: [
        'A case for it: ',
        { code: "case 'drawerClosed': return { ...state, isDrawerOpen: false };" },
        '.',
      ],
    },
    { kind: 'reload' },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Close"' },
    { kind: 'report', value: '["fuel-cell"]', action: 'drawerClosed', origin: 'DrawerHeader', screen: '1 item' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, detail: "changes"',
      rows: [
        {
          id: 31330046378009,
          type: 'useReducer/Shop',
          fields: [
            { key: 'origin', value: 'DrawerHeader' },
            { key: 'action', value: '{ type: "drawerClosed" }' },
            { key: 'changes', value: 'Shop.isDrawerOpen true → false' },
          ],
        },
      ],
      say: ['Fixed: the same action closes the drawer and nothing else. The fuel cell stays.'],
    },
  ],
  caption: {
    title: 'A reducer bug the screen cannot explain',
    text: 'The action, and the component that dispatched it, from one event',
  },
  description:
    'A replay of a coding agent at work on a React app whose cart empties when the cart drawer ' +
    'closes. It calls status, which lists the useReducer labelled Shop, clicks Close, and calls ' +
    'wait_for_event: the event useReducer/Shop has the origin DrawerHeader, the action ' +
    'drawerClosed, and Shop.items losing the fuel cell as Shop.isDrawerOpen goes from true to ' +
    'false. The agent says the reducer has no case for drawerClosed and its default returns the ' +
    'initial state; it adds the case, clicks Close again, and the event changes only ' +
    'Shop.isDrawerOpen while the cart keeps its item.',
});
