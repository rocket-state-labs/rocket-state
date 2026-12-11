import { page, type SidebarItem } from '../page';

/**
 * The sidebar of React hooks's own documentation (`/libraries/react/`): its groups and pages, in
 * reading order. Built with `page()` from `../page`, as every other sidebar is.
 */
export const reactHub: SidebarItem[] = [
  {
    text: "React's own hooks",
    items: [
      page('Your hooks, read by your agent', '/libraries/react/'),
      page('Connect your hooks', '/libraries/react/setup', [
        ['{ identify }', 'label'],
        ['rocketStateMcp', 'session'],
        ['reportRootErrors()', 'root-errors'],
      ]),
    ],
  },
  {
    text: 'What the agent reads',
    items: [
      page('State, actions and origins', '/libraries/react/what-the-agent-reads', [
        ['useReducer', 'actions'],
        ['useMemo', 'usememo'],
        ['origin', 'origin'],
      ]),
      page('Commits, not renders', '/libraries/react/lifecycle', [
        ['StrictMode', 'strict-mode'],
        ['startTransition', 'transitions'],
        ['Suspense', 'suspense'],
        ['<Activity>', 'activity'],
      ]),
      page('Labels, instances and endings', '/libraries/react/labels', [
        ['Row#2', 'numbered'],
        ['ended', 'ending'],
      ]),
      page('Any value with useReport', '/libraries/react/use-report', [
        ['useReport()', 'usereport'],
        ['<Report>', 'report-component'],
      ]),
      page('Forms and optimistic updates', '/libraries/react/forms', [
        ['useActionState', 'useactionstate'],
        ['FormData', 'formdata'],
        ['useOptimistic', 'useoptimistic'],
        ['settled', 'settled'],
      ]),
      page('Errors React catches', '/libraries/react/errors', [
        ['reportRootErrors()', 'reportrooterrors'],
      ]),
    ],
  },
  {
    text: 'What is sent',
    items: [
      page('What never leaves, and what it costs', '/libraries/react/privacy-and-cost', [
        ['redact', 'redaction'],
      ]),
      page('DevTools, the Compiler and React Native', '/libraries/react/tooling', [
        ['React Compiler', 'compiler'],
        ['React Native', 'react-native'],
      ]),
    ],
  },
  {
    text: 'In practice',
    items: [page('A message shown twice, found step by step', '/libraries/react/worked-session')],
  },
  {
    text: 'Reference',
    items: [
      page('rocket-state/adapters/react', '/libraries/react/reference', [
        ['useState()', 'usestate'],
        ['useReducer()', 'usereducer'],
        ['useActionState()', 'useactionstate'],
        ['useOptimistic()', 'useoptimistic'],
        ['useReport()', 'usereport'],
        ['reportRootErrors()', 'reportrooterrors'],
        ['Types', 'types'],
      ]),
      page('Tested releases', '/libraries/react/releases'),
    ],
  },
  {
    text: 'Beyond the adapter',
    items: [page('What the engine adds', '/libraries/react/engine')],
  },
];
