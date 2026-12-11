/**
 * MobX's replay, on the page of what the agent reads (`what-the-agent-reads.md`): the cart's
 * total stays at $0, and the agent finds a reaction of the app's that threw, which MobX caught
 * and only printed. Every result row is what
 * `npx rocket-state mcp` returned for this store in one recorded run: the ids are that run's,
 * and the second session's event is numbered on from the first, as the server numbers it after
 * a reload. The store, as the run made it (the button hands `addItem` its `data-id`, a string):
 *
 *     class ShopStore {
 *       catalog = new Map([[7, { name: 'Fuel cell', price: 40 }], [12, { name: 'Heat shield', price: 120 }]]);
 *       items = [];
 *       total = 0;
 *       constructor() { makeAutoObservable(this); }
 *       addItem(id) { this.items.push(id); }
 *     }
 *     reaction(() => shop.items.length, () => {
 *       shop.total = shop.items.reduce((sum, id) => sum + shop.catalog.get(id).price, 0);
 *     }, { name: 'updateTotal' });
 *     reportMobxObservable(shop, { identify: 'Shop' });
 */
import { defineAgentReplay } from '../../hub/replay/defineAgentReplay';

export const MobxAgentReplay = defineAgentReplay({
  library: 'mobx',
  source: 'mobx',
  label: 'Shop',
  appName: 'Orbit Supply',
  taskName: 'Cart total',
  assistant: 'claude',
  assistantName: 'Claude',
  card: {
    screen: { name: 'Cart total', value: '$0' },
    store: { path: 'Shop.total', value: '0' },
  },
  steps: [
    { kind: 'prompt', text: 'Add to cart puts the fuel cell in the cart, but the total stays at $0. Why?' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'status',
      detail: '',
      say: ['One store is connected: ', { code: 'Shop' }, ', from ', { code: 'mobx' }, '. I keep the cursor and click.'],
    },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Add to cart"' },
    { kind: 'report', value: '0', action: 'updateTotal', flag: 'error', screen: '$0' },
    { kind: 'report', value: '0', action: 'addItem', screen: '$0' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, detail: "changes"',
      rows: [
        {
          id: 23740967386002,
          type: 'error/mobx reaction',
          fields: [
            { key: 'action', value: '{ reaction: "updateTotal" }' },
            { key: 'error', value: `TypeError: Cannot read properties of undefined (reading 'price')` },
          ],
        },
        {
          id: 23740967386003,
          type: 'mobx/Shop',
          fields: [
            { key: 'action', value: '{ type: "addItem", args: ["7"] }' },
            { key: 'changes', value: 'Shop.items[0] → "7"' },
          ],
        },
      ],
      say: [
        'The click reached the store: ',
        { code: 'addItem' },
        ' put ',
        { code: '"7"' },
        ' in the cart. Then the reaction ',
        { code: 'updateTotal' },
        ' threw. MobX catches what a reaction throws and only prints it, so the app went on and ',
        { code: 'Shop.total' },
        ' stayed at 0.',
      ],
    },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'get_state',
      detail: 'path: "Shop.catalog"',
      say: [
        'The catalogue is a ',
        { code: 'Map' },
        ' keyed by numbers, ',
        { code: '7' },
        ' and ',
        { code: '12' },
        '. The button hands ',
        { code: 'addItem' },
        ' the string ',
        { code: '"7"' },
        ', and ',
        { code: 'catalog.get("7")' },
        ' finds nothing.',
      ],
    },
    {
      kind: 'tool',
      server: 'editor',
      call: 'edit',
      detail: 'src/stores/shop.ts',
      say: ['The reaction now looks the price up by number: ', { code: 'catalog.get(Number(id))' }, '.'],
    },
    { kind: 'reload' },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Add to cart"' },
    { kind: 'report', value: '40', action: 'addItem', flag: 'via updateTotal', screen: '$40' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, detail: "changes"',
      rows: [
        {
          id: 23740967386005,
          type: 'mobx/Shop',
          fields: [
            { key: 'action', value: '{ type: "addItem", args: ["7"], via: ["updateTotal"] }' },
            { key: 'changes', value: 'Shop.items[0] → "7", Shop.total 0 → 40' },
          ],
        },
      ],
      say: [
        'Fixed: no error, and ',
        { code: 'via' },
        ' names the reaction that wrote the total, ',
        { code: 'updateTotal' },
        '. The cart shows $40.',
      ],
    },
  ],
  caption: {
    title: 'A MobX bug the console only printed',
    text: 'A reaction that threw, found from one event',
  },
  description:
    'A replay of a coding agent at work on a MobX app whose cart total stays at $0. It calls ' +
    'status, which lists the store Shop, clicks Add to cart, and calls wait_for_event: an event ' +
    'error/mobx reaction says the reaction updateTotal threw a TypeError, and the event mobx/Shop ' +
    'has the action addItem with the argument "7". It reads Shop.catalog with get_state, a Map ' +
    'keyed by numbers, and says catalog.get("7") found nothing. It edits the reaction to look the ' +
    'price up by number, clicks again, and the event now names updateTotal in via, with ' +
    'Shop.total going from 0 to 40.',
});
