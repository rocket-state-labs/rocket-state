/**
 * TanStack Query's replay on its first page: an order is placed, and the list does not show
 * it. The agent finds an `invalidateQueries` whose key matched no query. Every result row is
 * what `npx rocket-state mcp` returned for this client in one recorded run (a `QueryClient`
 * reported with `trackCalls: true`, the list observed under `['orders']`, the mutation below):
 * the ids are that run's, and the second session's events are numbered on from the first, as
 * the server numbers them after a reload.
 *
 *     useMutation({
 *       mutationKey: ['placeOrder'],
 *       mutationFn: postOrder,
 *       onSuccess: () => queryClient.invalidateQueries({ queryKey: ['order'] }),
 *     });
 */
import { defineAgentReplay } from '../../hub/replay/defineAgentReplay';

export const TanStackQueryAgentReplay = defineAgentReplay({
  library: 'tanstack-query',
  source: 'tanstackQuery',
  label: 'Queries calls',
  appName: 'Orbit Supply',
  taskName: 'Orders list',
  assistant: 'claude',
  assistantName: 'Claude',
  card: {
    screen: { name: 'Orders listed', value: '2' },
    store: { path: 'Queries calls[0].matched', value: 'none' },
  },
  steps: [
    { kind: 'prompt', text: 'I place an order and the list does not show it until I reload. Why?' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'status',
      detail: '',
      say: [
        'The client is connected: ',
        { code: 'Queries ["orders"]' },
        ', ',
        { code: 'Queries mutations' },
        ' and ',
        { code: 'Queries calls' },
        '. I keep the cursor and place an order.',
      ],
    },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Place order"' },
    { kind: 'report', value: '0', action: 'invalidateQueries', screen: '2' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, settleMs: 300',
      rows: [
        {
          id: 18915681514007,
          type: 'tanstackQuery/Queries mutations',
          fields: [{ key: 'action', value: '{ type: "added", mutationId: 1, mutationKey: ["placeOrder"] }' }],
        },
        {
          id: 18915681514008,
          type: 'tanstackQuery/Queries mutations',
          fields: [{ key: 'action', value: '{ type: "pending", mutationId: 1, mutationKey: ["placeOrder"] }' }],
        },
        {
          id: 18915681514009,
          type: 'tanstackQuery/Queries calls',
          fields: [
            { key: 'action', value: '{ type: "invalidateQueries", matched: 0 }' },
            { key: 'changed', value: 'Queries calls[0]' },
          ],
        },
        {
          id: 18915681514010,
          type: 'tanstackQuery/Queries mutations',
          fields: [{ key: 'action', value: '{ type: "success", mutationId: 1, mutationKey: ["placeOrder"] }' }],
        },
      ],
      say: [
        'The order was saved: ',
        { code: 'placeOrder' },
        ' is a success. Its ',
        { code: 'onSuccess' },
        ' called ',
        { code: 'invalidateQueries' },
        ' with ',
        { code: "['order']" },
        ', which matched 0 queries. The list is ',
        { code: "['orders']" },
        ': nothing refetched it.',
      ],
    },
    {
      kind: 'tool',
      server: 'editor',
      call: 'edit',
      detail: 'src/orders/usePlaceOrder.ts',
      say: ['The invalidation now names the list: ', { code: "queryKey: ['orders']" }, '.'],
    },
    { kind: 'reload' },
    { kind: 'tool', server: 'browser', call: 'click', detail: '"Place order"' },
    { kind: 'report', value: '1', action: 'invalidateQueries', screen: '3' },
    {
      kind: 'tool',
      server: 'rocket-state',
      call: 'wait_for_event',
      detail: 'since: cursor, except: { label: "Queries mutations" }, settleMs: 300',
      rows: [
        {
          id: 18915681514019,
          type: 'tanstackQuery/Queries calls',
          fields: [{ key: 'action', value: '{ type: "invalidateQueries", matched: 1 }' }],
        },
        {
          id: 18915681514020,
          type: 'tanstackQuery/Queries ["orders"]',
          fields: [
            { key: 'origin', value: '"invalidateQueries"' },
            { key: 'action', value: '{ type: "invalidate" }' },
          ],
        },
        {
          id: 18915681514021,
          type: 'tanstackQuery/Queries ["orders"]',
          fields: [
            { key: 'origin', value: '"invalidateQueries"' },
            { key: 'action', value: '{ type: "fetch" }' },
          ],
        },
        {
          id: 18915681514022,
          type: 'tanstackQuery/Queries ["orders"]',
          fields: [
            { key: 'action', value: '{ type: "success" }' },
            { key: 'changed', value: '…, ["Queries [\\"orders\\"]"].data[2], …' },
          ],
        },
      ],
      say: ['Fixed: the call matched the list, which was invalidated and refetched, and shows the new order.'],
    },
  ],
  caption: {
    title: 'A TanStack Query bug the cache never mentions',
    text: 'An invalidation that matched nothing, found from one event',
  },
  description:
    'A replay of a coding agent at work on an app whose orders list does not show a new order. ' +
    'It calls status, which lists the labels Queries ["orders"], Queries mutations and Queries ' +
    'calls, clicks Place order, and calls wait_for_event: the mutation placeOrder succeeds, and ' +
    'the event Queries calls has the action invalidateQueries with matched 0. The agent says the ' +
    "invalidation named ['order'] while the list is ['orders'], so nothing refetched it; it edits " +
    'the key, clicks again, and the call matches 1 query, which is invalidated, refetched and ' +
    'shows the new order.',
});
