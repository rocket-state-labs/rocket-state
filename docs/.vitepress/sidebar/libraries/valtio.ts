import { page, type SidebarItem } from '../page';

/**
 * The sidebar of Valtio's own documentation (`/libraries/valtio/`): its groups and pages, in
 * reading order. Built with `page()` from `../page`, as every other sidebar is.
 */
export const valtioHub: SidebarItem[] = [
  {
    text: 'Valtio',
    items: [
      page('Your proxy, read by your agent', '/libraries/valtio/'),
      page('Connect your proxy', '/libraries/valtio/setup', [
        ['reportValtioProxy()', 'reportvaltioproxy'],
        ['rocketStateMcp', 'session'],
      ]),
    ],
  },
  {
    text: 'What the agent reads',
    items: [
      page('Mutations, turns and changes', '/libraries/valtio/what-the-agent-reads', [
        ['broadcast()', 'no-action'],
      ]),
      page('Getters, refs, Maps and Sets', '/libraries/valtio/values', [
        ['ref()', 'ref'],
        ['proxyMap(), proxySet()', 'proxymap'],
      ]),
      page('Promises in the state', '/libraries/valtio/promises', [
        ['use()', 'settled'],
        ['promiseRejectedWith', 'rejected'],
      ]),
      page('Proxies, labels and components', '/libraries/valtio/proxies', [
        ['useEffect()', 'in-a-component'],
        ['ended', 'ending'],
      ]),
    ],
  },
  {
    text: 'What is sent',
    items: [
      page('Choose what is reported', '/libraries/valtio/options', [
        ['select', 'select'],
      ]),
      page('What never leaves, and what it costs', '/libraries/valtio/privacy-and-cost', [
        ['redact', 'redaction'],
      ]),
    ],
  },
  {
    text: 'In practice',
    items: [page('A write Valtio never saw, found step by step', '/libraries/valtio/worked-session')],
  },
  {
    text: 'Reference',
    items: [
      page('rocket-state/adapters/valtio', '/libraries/valtio/reference', [
        ['reportValtioProxy()', 'reportvaltioproxy'],
        ['ReportValtioProxyOptions', 'types'],
      ]),
      page('Tested releases', '/libraries/valtio/releases'),
    ],
  },
  {
    text: 'Beyond the adapter',
    items: [page('What the engine adds', '/libraries/valtio/engine')],
  },
];
