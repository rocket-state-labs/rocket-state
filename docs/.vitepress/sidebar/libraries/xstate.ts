import { page, type SidebarItem } from '../page';

/**
 * The sidebar of XState's own documentation (`/libraries/xstate/`): its groups and pages, in
 * reading order. Built with `page()` from `../page`, as every other sidebar is.
 */
export const xstateHub: SidebarItem[] = [
  {
    text: 'XState and XState Store',
    items: [
      page('Your machines, read by your agent', '/libraries/xstate/'),
      page('Connect your actors', '/libraries/xstate/setup', [
        ['xstateInspector()', 'xstateinspector'],
        ['reportXStateActor()', 'reportxstateactor'],
        ['rocketStateMcp', 'session'],
      ]),
    ],
  },
  {
    text: 'What the agent reads',
    items: [
      page('The actor, as plain data', '/libraries/xstate/snapshots', [
        ['handles', 'handles'],
        ['childrenNotShown', 'bounds'],
      ]),
      page('Every event, and who sent it', '/libraries/xstate/events', [
        ['origin', 'origin'],
        ['notProcessed', 'not-processed'],
      ]),
      page('Invoked and spawned actors', '/libraries/xstate/children', [
        ['invoke', 'invoked'],
        ['spawn', 'spawned'],
        ['sendTo', 'between-actors'],
      ]),
      page('Stores and atoms of XState Store', '/libraries/xstate/store', [
        ['reportXStateStore()', 'reportxstatestore'],
        ['createAtom', 'atoms'],
        ['persist', 'persist'],
      ]),
      page('Actors, labels and React', '/libraries/xstate/actors', [
        ['useMachine', 'use-machine'],
        ['useActorRef', 'use-actor-ref'],
        ['stopReporting()', 'ending'],
      ]),
    ],
  },
  {
    text: 'What is sent',
    items: [
      page('Choose what is reported', '/libraries/xstate/options', [
        ['select', 'select'],
        ['ignoreEvent', 'ignoreevent'],
      ]),
      page('What never leaves, and what it costs', '/libraries/xstate/privacy-and-cost', [
        ['redact', 'redaction'],
      ]),
    ],
  },
  {
    text: 'In practice',
    items: [page('A declined card, found step by step', '/libraries/xstate/worked-session')],
  },
  {
    text: 'Reference',
    items: [
      page('rocket-state/adapters/xstate', '/libraries/xstate/reference', [
        ['xstateInspector()', 'xstateinspector'],
        ['reportXStateActor()', 'reportxstateactor'],
        ['reportXStateStore()', 'reportxstatestore'],
        ['Types', 'types'],
      ]),
      page('Tested releases', '/libraries/xstate/releases'),
    ],
  },
  {
    text: 'Beyond the adapter',
    items: [page('What the engine adds', '/libraries/xstate/engine')],
  },
];
