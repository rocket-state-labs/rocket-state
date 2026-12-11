import { page, type SidebarItem } from '../page';

/**
 * The sidebar of Legend-State's own documentation (`/libraries/legend-state/`): its groups and pages, in
 * reading order. Built with `page()` from `../page`, as every other sidebar is.
 */
export const legendStateHub: SidebarItem[] = [
  {
    text: 'Legend-State 1, 2 and 3',
    items: [
      page('Your observables, read by your agent', '/libraries/legend-state/'),
      page('Connect your observables', '/libraries/legend-state/setup', [
        ['reportLegendObservable()', 'reportlegendobservable'],
        ['rocketStateMcp', 'session'],
        ['useObservable()', 'in-a-component'],
      ]),
    ],
  },
  {
    text: 'What the agent reads',
    items: [
      page('Changes, values and labels', '/libraries/legend-state/what-the-agent-reads', [
        ['batch()', 'batch'],
        ['computed()', 'computed'],
        ['linked()', 'lazy'],
      ]),
      page('Where a change came from', '/libraries/legend-state/origins', [
        ['origin', 'origin'],
        ['loadingState', 'loadingstate'],
      ]),
      page('The sync state', '/libraries/legend-state/sync-state', [
        ['syncState', 'syncstate'],
        ['pendingChanges', 'pending-changes'],
        ['error', 'error'],
      ]),
      page('Observables, labels and history', '/libraries/legend-state/observables', [
        ['trackHistory()', 'history'],
        ['undoRedo()', 'undo-redo'],
      ]),
    ],
  },
  {
    text: 'What is sent',
    items: [
      page('What never leaves, and what it costs', '/libraries/legend-state/privacy-and-cost', [
        ['redact', 'redaction'],
      ]),
    ],
  },
  {
    text: 'In practice',
    items: [page('A lost write, found step by step', '/libraries/legend-state/worked-session')],
  },
  {
    text: 'Reference',
    items: [
      page('rocket-state/adapters/legend-state', '/libraries/legend-state/reference', [
        ['reportLegendObservable()', 'reportlegendobservable'],
        ['Types', 'types'],
      ]),
      page('Tested releases', '/libraries/legend-state/releases'),
    ],
  },
  {
    text: 'Beyond the adapter',
    items: [page('What the engine adds', '/libraries/legend-state/engine')],
  },
];
