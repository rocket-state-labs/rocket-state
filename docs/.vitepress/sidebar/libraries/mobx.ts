import { page, type SidebarItem } from '../page';

/**
 * The sidebar of MobX's own documentation (`/libraries/mobx/`): its groups and pages, in
 * reading order. Built with `page()` from `../page`, as every other sidebar is.
 */
export const mobxHub: SidebarItem[] = [
  {
    text: 'MobX',
    items: [
      page('Your store, read by your agent', '/libraries/mobx/'),
      page('Connect your store', '/libraries/mobx/setup', [
        ['reportMobxObservable()', 'reportmobxobservable'],
        ['rocketStateMcp', 'session'],
        ['mobx-state-tree', 'mobx-state-tree'],
      ]),
    ],
  },
  {
    text: 'What the agent reads',
    items: [
      page('Actions, changes and errors', '/libraries/mobx/what-the-agent-reads', [
        ['action', 'actions'],
        ['runInAction', 'run-in-action'],
        ['error/mobx reaction', 'reaction-errors'],
      ]),
      page('Flows and reactions', '/libraries/mobx/flows-and-reactions', [
        ['flow', 'flows'],
        ['via', 'via'],
      ]),
      page('Root stores, labels and endings', '/libraries/mobx/stores', [
        ['RootStore', 'root-store'],
        ['useLocalObservable', 'in-a-component'],
      ]),
    ],
  },
  {
    text: 'What is sent',
    items: [
      page('Choose what is reported', '/libraries/mobx/options', [
        ['computeds', 'computeds'],
        ['omit', 'omit'],
      ]),
      page('What never leaves, and what it costs', '/libraries/mobx/privacy-and-cost', [
        ['redact', 'redaction'],
        ['onBecomeObserved', 'observed'],
      ]),
    ],
  },
  {
    text: 'In practice',
    items: [page('A race, found step by step', '/libraries/mobx/worked-session')],
  },
  {
    text: 'Reference',
    items: [
      page('rocket-state/adapters/mobx', '/libraries/mobx/reference', [
        ['reportMobxObservable()', 'reportmobxobservable'],
        ['Types', 'types'],
      ]),
      page('Tested releases', '/libraries/mobx/releases'),
    ],
  },
  {
    text: 'Beyond the adapter',
    items: [page('What the engine adds', '/libraries/mobx/engine')],
  },
];
