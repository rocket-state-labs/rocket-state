import { page, type SidebarItem } from '../page';

/**
 * The sidebar of Jotai's own documentation (`/libraries/jotai/`): its groups and pages, in
 * reading order. Built with `page()` from `../page`, as every other sidebar is.
 */
export const jotaiHub: SidebarItem[] = [
  {
    text: 'Jotai',
    items: [
      page('Your atoms, read by your agent', '/libraries/jotai/'),
      page('Connect your atoms', '/libraries/jotai/setup', [
        ['reportJotaiAtoms()', 'reportjotaiatoms'],
        ['rocketStateMcp', 'session'],
        ['useStore()', 'provider'],
      ]),
    ],
  },
  {
    text: 'What the agent reads',
    items: [
      page('Atoms, labels and changes', '/libraries/jotai/what-the-agent-reads', [
        ['Derived atoms', 'derived'],
        ['A read that throws', 'read-throws'],
      ]),
      page('The write that made a change', '/libraries/jotai/actions', [
        ['actions', 'actions'],
        ['store.set', 'store-set'],
        ['debugLabel', 'names'],
      ]),
      page('Async atoms', '/libraries/jotai/async', [
        ['Promise', 'pending'],
        ['promiseRejectedWith', 'rejected'],
        ['unwrap()', 'unwrap'],
      ]),
      page('Atoms in atoms', '/libraries/jotai/held-atoms', [['splitAtom()', 'split-atom']]),
      page('Families', '/libraries/jotai/families', [
        ['reportJotaiFamily()', 'reportjotaifamily'],
        ['identifyParam', 'identifyparam'],
        ['remove()', 'removed'],
      ]),
      page('Mounting, stores and labels', '/libraries/jotai/mounting', [
        ['onMount', 'on-mount'],
        ['Provider', 'stores'],
        ['Ending', 'ending'],
      ]),
    ],
  },
  {
    text: 'What is sent',
    items: [
      page('What never leaves, and what it costs', '/libraries/jotai/privacy-and-cost', [
        ['redact', 'redaction'],
      ]),
    ],
  },
  {
    text: 'In practice',
    items: [page('A race, found step by step', '/libraries/jotai/worked-session')],
  },
  {
    text: 'Reference',
    items: [
      page('rocket-state/adapters/jotai', '/libraries/jotai/reference', [
        ['reportJotaiAtoms()', 'reportjotaiatoms'],
        ['reportJotaiFamily()', 'reportjotaifamily'],
        ['Types', 'types'],
      ]),
      page('Tested releases', '/libraries/jotai/releases'),
    ],
  },
  {
    text: 'Beyond the adapter',
    items: [page('What the engine adds', '/libraries/jotai/engine')],
  },
];
