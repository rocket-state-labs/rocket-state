/**
 * A query's life, as the agent read it in one recorded run: a list observed `['orders']`
 * with `staleTime: 400` and `gcTime: 600`, mounted, answered, left to turn stale, unmounted
 * and collected. Each step is the event `npx rocket-state mcp` returned for it
 * (`list_events`, `detail: "changes"`): its id, its time and its changes are that run's.
 * `<TanStackQueryLife>` draws it.
 */
import type { EventChange } from '../../hub/eventText';

export interface QueryLifeStep {
  /** The word the query's `state` holds after the event: the devtools' word. */
  state: string;
  /** The event's action type, or `ended`. */
  action: string;
  /** What the app did, in a few words. */
  happened: string;
  /** `status`, `fetchStatus` and `observers` after the event. */
  fields: Array<{ name: string; value: string }>;
  id: number;
  msSinceSessionStart: number;
  changes: EventChange[];
  ended?: true;
}

const LABEL_PATH = '["Queries [\\"orders\\"]"]';

const ORDERS = [
  { id: 1, item: 'Fuel cell' },
  { id: 2, item: 'Heat shield' },
];

export const QUERY_LIFE: readonly QueryLifeStep[] = [
  {
    state: 'inactive',
    action: 'added',
    happened: 'The list mounts: useQuery makes the query in the cache.',
    fields: [
      { name: 'status', value: 'pending' },
      { name: 'fetchStatus', value: 'idle' },
      { name: 'observers', value: '0' },
    ],
    id: 51295242727002,
    msSinceSessionStart: 64,
    changes: [
      {
        path: LABEL_PATH,
        after: {
          queryKey: ['orders'],
          state: 'inactive',
          status: 'pending',
          fetchStatus: 'idle',
          isStale: true,
          isInvalidated: false,
          observers: 0,
          dataUpdatedAt: 0,
          error: null,
          errorUpdatedAt: 0,
          fetchFailureCount: 0,
          fetchFailureReason: null,
        },
      },
    ],
  },
  {
    state: 'stale',
    action: 'observers',
    happened: 'Its observer subscribes. No data yet, so it is stale.',
    fields: [
      { name: 'status', value: 'pending' },
      { name: 'fetchStatus', value: 'idle' },
      { name: 'observers', value: '1' },
    ],
    id: 51295242727003,
    msSinceSessionStart: 65,
    changes: [
      { path: `${LABEL_PATH}.state`, before: 'inactive', after: 'stale' },
      { path: `${LABEL_PATH}.observers`, before: 0, after: 1 },
    ],
  },
  {
    state: 'fetching',
    action: 'fetch',
    happened: 'The cache calls the query function.',
    fields: [
      { name: 'status', value: 'pending' },
      { name: 'fetchStatus', value: 'fetching' },
      { name: 'observers', value: '1' },
    ],
    id: 51295242727004,
    msSinceSessionStart: 65,
    changes: [
      { path: `${LABEL_PATH}.state`, before: 'stale', after: 'fetching' },
      { path: `${LABEL_PATH}.fetchStatus`, before: 'idle', after: 'fetching' },
    ],
  },
  {
    state: 'fresh',
    action: 'success',
    happened: 'The answer arrives. Fresh for staleTime, 400 ms here.',
    fields: [
      { name: 'status', value: 'success' },
      { name: 'fetchStatus', value: 'idle' },
      { name: 'observers', value: '1' },
    ],
    id: 51295242727005,
    msSinceSessionStart: 98,
    changes: [
      { path: `${LABEL_PATH}.state`, before: 'fetching', after: 'fresh' },
      { path: `${LABEL_PATH}.status`, before: 'pending', after: 'success' },
      { path: `${LABEL_PATH}.fetchStatus`, before: 'fetching', after: 'idle' },
      { path: `${LABEL_PATH}.isStale`, before: true, after: false },
      { path: `${LABEL_PATH}.dataUpdatedAt`, before: 0, after: 1797013125946 },
      { path: `${LABEL_PATH}.data`, after: ORDERS },
    ],
  },
  {
    state: 'stale',
    action: 'stale',
    happened: 'staleTime passes. Nothing was fetched: only the staleness turned.',
    fields: [
      { name: 'status', value: 'success' },
      { name: 'fetchStatus', value: 'idle' },
      { name: 'observers', value: '1' },
    ],
    id: 51295242727006,
    msSinceSessionStart: 500,
    changes: [
      { path: `${LABEL_PATH}.state`, before: 'fresh', after: 'stale' },
      { path: `${LABEL_PATH}.isStale`, before: false, after: true },
    ],
  },
  {
    state: 'inactive',
    action: 'observers',
    happened: 'The list unmounts. The cache keeps the data for gcTime, 600 ms here.',
    fields: [
      { name: 'status', value: 'success' },
      { name: 'fetchStatus', value: 'idle' },
      { name: 'observers', value: '0' },
    ],
    id: 51295242727007,
    msSinceSessionStart: 622,
    changes: [
      { path: `${LABEL_PATH}.state`, before: 'stale', after: 'inactive' },
      { path: `${LABEL_PATH}.isStale`, before: true, after: false },
      { path: `${LABEL_PATH}.observers`, before: 1, after: 0 },
    ],
  },
  {
    state: 'gone',
    action: 'ended',
    happened: 'gcTime passes with no observer: the cache removes the query.',
    fields: [{ name: 'get_state', value: 'ended' }],
    id: 51295242727008,
    msSinceSessionStart: 1223,
    changes: [],
    ended: true,
  },
];
