import { page, type SidebarItem } from '../page';

/**
 * The sidebar of Redux's own documentation (`/libraries/redux/`): its groups and pages, in
 * reading order. Built with `page()` from `../page`, as every other sidebar is.
 */
export const reduxHub: SidebarItem[] = [
  {
    text: 'Redux and Redux Toolkit',
    items: [
      page('Your store, read by your agent', '/libraries/redux/'),
      page('Connect your store', '/libraries/redux/setup', [
        ['reduxReporter()', 'reduxreporter'],
        ['rocketStateMcp', 'session'],
        ['reportReduxStore()', 'reportreduxstore'],
      ]),
    ],
  },
  {
    text: 'What the agent reads',
    items: [
      page('Actions, changes and errors', '/libraries/redux/what-the-agent-reads', [
        ['changedInPlace', 'changed-in-place'],
        ['error', 'errors'],
      ]),
      page('Thunks, listeners and RTK Query', '/libraries/redux/async', [
        ['createAsyncThunk', 'thunks'],
        ['createListenerMiddleware', 'listeners'],
        ['createApi', 'rtk-query'],
      ]),
      page('Stores, labels and reloads', '/libraries/redux/stores', [
        ['stopReporting()', 'ending'],
      ]),
    ],
  },
  {
    text: 'What is sent',
    items: [
      page('Choose what is reported', '/libraries/redux/options', [
        ['actionsDenylist', 'actionsdenylist'],
        ['stateSanitizer', 'statesanitizer'],
        ['selectors', 'selectors'],
      ]),
      page('What never leaves, and what it costs', '/libraries/redux/privacy-and-cost', [
        ['redact', 'redaction'],
      ]),
    ],
  },
  {
    text: 'In practice',
    items: [page('A race, found step by step', '/libraries/redux/worked-session')],
  },
  {
    text: 'Reference',
    items: [
      page('rocket-state/adapters/redux', '/libraries/redux/reference', [
        ['reduxReporter()', 'reduxreporter'],
        ['reportReduxStore()', 'reportreduxstore'],
        ['Types', 'types'],
      ]),
      page('Tested releases', '/libraries/redux/releases'),
    ],
  },
  {
    text: 'Beyond the adapter',
    items: [page('What the engine adds', '/libraries/redux/engine')],
  },
];
