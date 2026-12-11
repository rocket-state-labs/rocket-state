import { page, type SidebarItem } from '../page';

/**
 * The sidebar of Zustand's own documentation (`/libraries/zustand/`): its groups and pages, in
 * reading order. Built with `page()` from `../page`, as every other sidebar is.
 */
export const zustandHub: SidebarItem[] = [
  {
    text: 'Zustand',
    items: [
      page('Your store, read by your agent', '/libraries/zustand/'),
      page('Connect your store', '/libraries/zustand/setup', [
        ['zustandReporter()', 'zustandreporter'],
        ['rocketStateMcp', 'session'],
        ['reportZustandStore()', 'reportzustandstore'],
      ]),
    ],
  },
  {
    text: 'What the agent reads',
    items: [
      page('Writes, names and state', '/libraries/zustand/what-the-agent-reads', [
        ["set(…, 'name')", 'names'],
        ['slices', 'slices'],
      ]),
      page('Among your middlewares', '/libraries/zustand/middlewares', [
        ['devtools', 'devtools'],
        ['persist', 'persist'],
        ['immer', 'immer'],
        ['combine', 'combine'],
        ['redux', 'redux'],
      ]),
      page('Hydration and resets', '/libraries/zustand/persist-and-reset', [
        ['origin: persist', 'hydration'],
        ['origin: reset', 'reset'],
      ]),
      page('Stores, labels and reloads', '/libraries/zustand/stores', [
        ['stopReporting()', 'ending'],
      ]),
    ],
  },
  {
    text: 'What is sent',
    items: [
      page('What never leaves, and what it costs', '/libraries/zustand/privacy-and-cost', [
        ['redact', 'redaction'],
      ]),
    ],
  },
  {
    text: 'In practice',
    items: [page('A sign-out, found step by step', '/libraries/zustand/worked-session')],
  },
  {
    text: 'Reference',
    items: [
      page('rocket-state/adapters/zustand', '/libraries/zustand/reference', [
        ['zustandReporter()', 'zustandreporter'],
        ['reportZustandStore()', 'reportzustandstore'],
        ['Types', 'types'],
      ]),
      page('Tested releases', '/libraries/zustand/releases'),
    ],
  },
  {
    text: 'Beyond the adapter',
    items: [page('What the engine adds', '/libraries/zustand/engine')],
  },
];
