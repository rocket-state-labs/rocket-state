/**
 * The places the library runs, as the "Launch from any orbit" section shows them:
 * a badge in the row, and a satellite that reports to the MCP server on the
 * reader's machine. The two events of each are what an app of that kind might
 * report; their fields are the ones `list_events` returns (`summarizeEvent` in
 * `src/mcp/eventViews.ts`). Keep them true.
 */
import type { RuntimeId } from './RuntimeLogo.vue';

export interface ReportedEvent {
  type: string;
  fields: Array<{ key: string; value: string }>;
}

export interface Runtime {
  id: RuntimeId;
  name: string;
  /** The page that says how to use the library there. */
  link: string;
  /** Which of the three orbits its satellite is on, from the outside in. */
  orbit: 0 | 1 | 2;
  /** Where on that orbit it starts, as a share of one turn. The five are a fifth of a turn apart. */
  phase: number;
  events: [ReportedEvent, ReportedEvent];
}

export const RUNTIMES: Runtime[] = [
  {
    id: 'javascript',
    name: 'JavaScript',
    link: '/learn/state/hold-a-value',
    orbit: 0,
    phase: 0.06,
    events: [
      {
        type: 'pod/Settings',
        fields: [
          { key: 'origin', value: 'ThemeToggle' },
          { key: 'changed', value: 'Settings.theme' },
        ],
      },
      { type: 'satellite/ApplyTheme', fields: [{ key: 'triggeredBy', value: 'Settings.theme' }] },
    ],
  },
  {
    id: 'node',
    name: 'Node.js',
    link: '/learn/install',
    orbit: 1,
    phase: 0.46,
    events: [
      {
        type: 'pod/Jobs',
        fields: [
          { key: 'origin', value: 'Scheduler' },
          { key: 'changed', value: 'Jobs.queue[3]' },
        ],
      },
      { type: 'computedPod/Pending', fields: [{ key: 'triggeredBy', value: 'Jobs.queue' }] },
    ],
  },
  {
    id: 'react',
    name: 'React',
    link: '/learn/react/use-pod-value',
    orbit: 0,
    phase: 0.66,
    events: [
      {
        type: 'pod/Cart',
        fields: [
          { key: 'origin', value: 'AddButton' },
          { key: 'changed', value: 'Cart.items[0]' },
        ],
      },
      { type: 'usePodValue/CartBadge', fields: [{ key: 'triggeredBy', value: 'Cart.items' }] },
    ],
  },
  {
    id: 'react-native',
    name: 'React Native',
    link: '/learn/react/react-native',
    orbit: 1,
    phase: 0.86,
    events: [
      {
        type: 'pod/Session',
        fields: [
          { key: 'origin', value: 'LoginScreen' },
          { key: 'changed', value: 'Session.user' },
        ],
      },
      { type: 'satellite/SaveSession', fields: [{ key: 'triggeredBy', value: 'Session.user' }] },
    ],
  },
  {
    id: 'next',
    name: 'Next.js',
    link: '/learn/react/server-rendering',
    orbit: 2,
    phase: 0.26,
    events: [
      {
        type: 'pod/Filters',
        fields: [
          { key: 'origin', value: 'SearchBox' },
          { key: 'changed', value: 'Filters.query' },
        ],
      },
      { type: 'computedPod/Results', fields: [{ key: 'triggeredBy', value: 'Filters.query' }] },
    ],
  },
];
