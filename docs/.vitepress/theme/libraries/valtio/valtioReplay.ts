/**
 * Valtio's replay on its first page: typing in an edit form renames the product in the
 * catalogue before Save, and the agent finds one proxy kept in two places. Every result row is
 * what `npx rocket-state mcp` returned for this state (Valtio 2.3.2, the real adapter) in one
 * recorded run: the ids are that run's, and the second session's events are numbered on from
 * the first, as the server numbers them after a reload.
 *
 *     const shop = proxy({ products: [{ id: 1, name: 'Fuel cell' }, { id: 2, name: 'Heat shield' }],
 *       editing: null });
 *     // The bug: the product's own proxy, not a copy
 *     shop.editing = shop.products.find((product) => product.id === 2) ?? null;
 *     shop.editing.name = 'Heat shield Mk II';
 *
 * (The home page's scene plays Valtio's other story, a badge that read the proxy without
 * `useSnapshot()`: this one is a bug of Valtio's own model, a proxy shared by two paths.)
 */
import { defineAgentReplay } from '../../hub/replay/defineAgentReplay';

export const ValtioAgentReplay = defineAgentReplay({
  library: 'valtio',
  source: 'valtio',
  label: 'Shop',
  appName: 'Orbit Supply',
  taskName: 'Product editor',
  assistant: 'claude',
  assistantName: 'Claude',
  card: {
    screen: { name: 'Renamed in the catalogue', value: 'no' },
    store: { path: 'Shop.products[1].name', value: 'Heat shield' },
  },
  steps: [
    {
      kind: 'prompt',
      text: 'Typing in the edit form renames the product in the catalogue before I press Save. Why?',
    },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'status',
      detail: '',
      say: ['One state is connected: ', { code: 'Shop' }, ', from ', { code: 'valtio' }, '. I keep the cursor, open the editor and type.'],
    },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Edit" on Heat shield' },
    { kind: 'report', value: 'Heat shield' },
    { kind: 'tool', server: 'browser', call: 'fill', detail: 'Name: "Heat shield Mk II"' },
    { kind: 'report', value: 'Heat shield Mk II', screen: 'yes' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, settleMs: 300, detail: "changes"',
      rows: [
        {
          id: 17380649838002,
          type: 'valtio/Shop',
          fields: [{ key: 'changes', value: 'Shop.editing null → { id: 2, name: "Heat shield" }' }],
        },
        {
          id: 17380649838003,
          type: 'valtio/Shop',
          fields: [
            {
              key: 'changes',
              value:
                'Shop.products[1].name "Heat shield" → "Heat shield Mk II", ' +
                'Shop.editing.name "Heat shield" → "Heat shield Mk II"',
            },
          ],
        },
      ],
      say: [
        'One write, two paths: typing changed ',
        { code: 'Shop.editing.name' },
        ' and ',
        { code: 'Shop.products[1].name' },
        ' in one event. ',
        { code: 'editing' },
        ' is not a copy: it is the very proxy of the product, and Valtio shares a proxy put in two places.',
      ],
    },
    {
      kind: 'tool',
      server: 'editor',
      call: 'edit',
      detail: 'src/state/shop.ts',
      say: ['Edit now takes a copy of the product: ', { code: 'shop.editing = { ...product }' }, '.'],
    },
    { kind: 'reload' },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Edit" on Heat shield' },
    { kind: 'report', value: 'Heat shield' },
    { kind: 'tool', server: 'browser', call: 'fill', detail: 'Name: "Heat shield Mk II"' },
    { kind: 'report', value: 'Heat shield', screen: 'no' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, settleMs: 300, detail: "changes"',
      rows: [
        {
          id: 17380649838005,
          type: 'valtio/Shop',
          fields: [{ key: 'changes', value: 'Shop.editing null → { id: 2, name: "Heat shield" }' }],
        },
        {
          id: 17380649838006,
          type: 'valtio/Shop',
          fields: [{ key: 'changes', value: 'Shop.editing.name "Heat shield" → "Heat shield Mk II"' }],
        },
      ],
      say: ['Fixed: typing changes ', { code: 'Shop.editing.name' }, ' alone, and the catalogue keeps Heat shield until Save.'],
    },
  ],
  caption: {
    title: 'A Valtio bug in one event',
    text: 'One proxy in two places, found from the paths a write changed',
  },
  description:
    'A replay of a coding agent at work on a Valtio app whose edit form renames the product in ' +
    'the catalogue before Save. It calls status, which lists the state Shop, clicks Edit on the ' +
    'heat shield and types a new name, and calls wait_for_event: the second event changed both ' +
    'Shop.products[1].name and Shop.editing.name. The agent says editing is the very proxy of ' +
    'the product, which Valtio shares between the two places; it edits the code to take a copy, does ' +
    'the same again, and the event now changes Shop.editing.name alone.',
});
