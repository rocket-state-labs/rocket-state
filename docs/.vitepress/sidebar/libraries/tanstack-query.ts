import { page, type SidebarItem } from '../page';

/**
 * The sidebar of TanStack Query's own documentation (`/libraries/tanstack-query/`): its groups and pages, in
 * reading order. Built with `page()` from `../page`, as every other sidebar is.
 */
export const tanstackQueryHub: SidebarItem[] = [
  {
    text: 'TanStack Query',
    items: [
      page('Your cache, read by your agent', '/libraries/tanstack-query/'),
      page('Connect your client', '/libraries/tanstack-query/setup', [
        ['reportQueryClient()', 'reportqueryclient'],
        ['rocketStateMcp', 'session'],
        ['useQueryClient()', 'in-a-component'],
      ]),
    ],
  },
  {
    text: 'What the agent reads',
    items: [
      page("A query's life", '/libraries/tanstack-query/queries', [
        ['state', 'state'],
        ['ended', 'ending'],
      ]),
      page('Fetches, failures and writes', '/libraries/tanstack-query/changes', [
        ['retry', 'failures'],
        ['cancelQueries', 'cancelled'],
        ['setQueryData', 'set-query-data'],
        ['hydrate', 'hydration'],
      ]),
      page('Mutations', '/libraries/tanstack-query/mutations', [
        ['onMutate', 'optimistic'],
        ['variables', 'mutation-value'],
      ]),
      page('Calls of the client', '/libraries/tanstack-query/calls', [
        ['trackCalls', 'track-calls'],
        ['matched', 'matched'],
      ]),
      page('Clients, labels and sessions', '/libraries/tanstack-query/clients'),
    ],
  },
  {
    text: 'What is sent',
    items: [
      page('Choose what is reported', '/libraries/tanstack-query/options', [
        ['serializeData', 'serializedata'],
        ['shouldReportQuery', 'shouldreportquery'],
        ['shouldReportMutation', 'shouldreportmutation'],
      ]),
      page('What never leaves, and what it costs', '/libraries/tanstack-query/privacy-and-cost', [
        ['redact', 'redaction'],
      ]),
    ],
  },
  {
    text: 'In practice',
    items: [page('An optimistic update, found step by step', '/libraries/tanstack-query/worked-session')],
  },
  {
    text: 'Reference',
    items: [
      page('rocket-state/adapters/tanstack-query', '/libraries/tanstack-query/reference', [
        ['reportQueryClient()', 'reportqueryclient'],
        ['Types', 'types'],
      ]),
      page('Tested releases', '/libraries/tanstack-query/releases'),
    ],
  },
  {
    text: 'Beyond the adapter',
    items: [page('What the engine adds', '/libraries/tanstack-query/engine')],
  },
];
