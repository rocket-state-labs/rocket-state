import type { DefaultTheme } from 'vitepress';
import { librarySidebars } from './sidebar/libraries';
import { LIBRARIES } from './theme/libraries/libraries';
import { page, type SidebarItem } from './sidebar/page';

const why: SidebarItem[] = [
  {
    // What every app gets, whatever holds its state
    text: 'For every app',
    items: [
      page('The case for it', '/why/', [
        ['Your agent', 'agents'],
        ['Any library', 'any-library'],
        ['The engine', 'engine'],
      ]),
      page('Every release of every library, tested', '/why/adapter-compatibility'),
      page('Questions people ask', '/why/faq'),
    ],
  },
  {
    // The case for moving to Rocket State's own engine
    text: 'The engine',
    items: [
      page('Speed, memory and startup', '/why/speed'),
      page('Bundle size', '/why/bundle-size'),
      page('Feature comparison', '/why/comparison'),
      page('React 16.8 to 19', '/why/react-compatibility'),
      page('Trade-offs, and why', '/why/trade-offs'),
      page('The full benchmark report', '/why/report'),
    ],
  },
];

/**
 * The Agent arm: what a coding agent reads, whatever holds the app's state. It starts with the
 * way in (`/agent/`), then the setup, what the agent works with, what the app sends, and shipping.
 */
const agent: SidebarItem[] = [
  {
    text: 'Start',
    items: [
      page('Give your agent your state', '/agent/'),
      page('Run the server, connect your agent', '/agent/connect', [
        ['npx rocket-state mcp', 'the-server'],
        ['npx rocket-state skills', 'skills'],
      ]),
      page('Turn a session on', '/agent/session', [
        ['rocketStateMcp', 'rocketstatemcp'],
        ['enable({ mcp })', 'mcp-option'],
        ['Alongside pods', 'alongside-pods'],
      ]),
      page('Find your library', '/libraries/'),
    ],
  },
  {
    text: 'What the agent does',
    items: [
      page('The loop and the tools', '/agent/loop', [
        ['status', 'status'],
        ['wait_for_event', 'wait-for-event'],
        ['get_state', 'get-state'],
        ['find_in_state', 'find-in-state'],
        ['filters', 'filters'],
      ]),
      page('What the agent reads back', '/agent/events', [
        ['origin', 'origin'],
        ['action', 'action'],
        ['changedInPlace', 'changed-in-place'],
        ['ended', 'ended'],
        ['__type', 'tags'],
      ]),
    ],
  },
  {
    text: 'What the app sends',
    items: [
      page('What never leaves the page', '/agent/redaction', [
        ['redact', 'redact'],
        ['defaultRedactedKeys', 'defaultredactedkeys'],
      ]),
      page('Tell the agent what threw', '/agent/errors', [
        ['reportErrors()', 'reporterrors'],
        ['reportRootErrors()', 'reportrooterrors'],
      ]),
      page('Events of your own', '/agent/broadcast', [['broadcast()', 'broadcast']]),
      page('Any other store', '/agent/any-store', [['reportStore()', 'reportstore']]),
    ],
  },
  {
    text: 'Ship it',
    items: [
      page('Out of your production build', '/agent/production'),
      page('When something does not show up', '/agent/troubleshooting'),
    ],
  },
];

const learnGroups: SidebarItem[] = [
  {
    text: 'Start',
    items: [
      page('Install', '/learn/install', [
        ['rocket-state', 'rocket-state'],
        ['/react', 'react'],
        ['/async', 'async'],
        ['/reducer', 'reducer'],
        ['/devtools', 'devtools'],
        ['/collections', 'collections'],
        ['/adapters', 'adapters'],
      ]),
      page('Build something in 5 minutes', '/learn/quickstart'),
      page('How it works, in one picture', '/learn/how-it-works'),
    ],
  },
  {
    text: 'State',
    items: [
      page('Hold a value', '/learn/state/hold-a-value', [
        ['pod()', 'pod'],
        ['.get()', 'get'],
        ['.peek()', 'peek'],
        ['.set()', 'set'],
      ]),
      page('Reach into objects', '/learn/state/objects', [
        ['state$.user.name', 'child-pods'],
        ['.readonly()', 'readonly'],
      ]),
      page('Work with lists', '/learn/state/lists', [
        ['.push()', 'push'],
        ['.remove()', 'remove'],
        ['.length', 'length'],
      ]),
      page('Look things up by key', '/learn/state/maps-and-sets', [
        ['enableMapsAndSets()', 'enablemapsandsets'],
        ['.get(key)', 'get-key'],
        ['.set(key, value)', 'set-key'],
        ['.has()', 'has'],
        ['.size', 'size'],
        ['.add()', 'add'],
      ]),
      page('Derive state from other state', '/learn/state/derive', [['pod(() => ...)', 'computed']]),
      page('Run code when state changes', '/learn/state/react-to-changes', [
        ['satellite()', 'satellite'],
        ['.onChange()', 'onchange'],
      ]),
      page('Wait until something is true', '/learn/state/liftoff', [['liftoff()', 'liftoff']]),
      page('Update many things, react once', '/learn/state/launch-pods', [
        ['launchPods()', 'launchpods'],
      ]),
      page('Decide what counts as a change', '/learn/state/should-update', [
        ['shouldUpdate', 'shouldupdate'],
      ]),
      page('Keep state across reloads', '/learn/state/persist', [
        ['persist()', 'persist'],
        ['.isHydrated', 'ishydrated'],
      ]),
      page('Undo, reset and restore', '/learn/state/restore', [
        ['.snapshot()', 'snapshot'],
        ['.restore()', 'restore'],
        ['.reset()', 'reset'],
      ]),
      page('Reset the whole app', '/learn/state/restore-pods', [
        ['restorePods()', 'restorepods'],
        ['restorable', 'restorable'],
      ]),
    ],
  },
  {
    text: 'React',
    items: [
      page('Read state in a component', '/learn/react/use-pod-value', [
        ['usePodValue()', 'usepodvalue'],
        ['isEqual', 'isequal'],
        ['Which hook', 'which-hook'],
      ]),
      page('Re-render one piece of a component', '/learn/react/satellite', [
        ['<Satellite>', 'satellite'],
      ]),
      page('Render long lists', '/learn/react/lists', [
        ['<Satellite.Each>', 'satellite-each'],
        ['keyExtractor', 'keyextractor'],
      ]),
      page('State owned by one component', '/learn/react/local-state', [['usePod()', 'usepod']]),
      page('Remember a value without re-rendering', '/learn/react/ref-pod', [
        ['useRefPod()', 'userefpod'],
        ['refPod()', 'refpod'],
      ]),
      page('Side effects in a component', '/learn/react/use-satellite', [
        ['useSatellite()', 'usesatellite'],
      ]),
      page('Bring props and other hooks into pods', '/learn/react/synced-pod', [
        ['useSyncedPod()', 'usesyncedpod'],
      ]),
      page('Server rendering and Next.js', '/learn/react/server-rendering', [
        ['.hydrate()', 'hydrate'],
      ]),
      page('React Native and Expo', '/learn/react/react-native'),
    ],
  },
  {
    text: 'Async',
    items: [
      page('Fetch data', '/learn/async/fetch-data', [
        ['asyncPod()', 'asyncpod'],
        ['.fetch()', 'fetch'],
        ['.refetch()', 'refetch'],
        ['.cancel()', 'cancel'],
        ['onCancel()', 'oncancel'],
        ['useAsyncPod()', 'useasyncpod'],
      ]),
    ],
  },
  {
    text: 'Actions',
    items: [
      page('Redux-style reducers', '/learn/actions/reducers', [
        ['reducerPod()', 'reducerpod'],
        ['.dispatch()', 'dispatch'],
        ['middleware', 'middleware'],
        ['useReducerPod()', 'usereducerpod'],
      ]),
    ],
  },
  {
    text: 'In practice',
    items: [
      page('Debug with Redux DevTools', '/learn/practice/devtools', [
        ['identify', 'identify'],
        ['rocketStateReduxDevTools', 'rocketstatereduxdevtools'],
        ['broadcast()', 'broadcast'],
      ]),
      page('Name where a change came from', '/learn/practice/origin', [['origin()', 'origin']]),
      page('TypeScript', '/learn/practice/typescript', [
        ['Pod<T>', 'pod-type'],
        ['ReadonlyPod<T>', 'readonlypod-type'],
      ]),
      page('Test your state', '/learn/practice/testing'),
      page('Share state across modules', '/learn/practice/modules'),
      page('Recipes', '/learn/practice/recipes'),
      page('Errors and what they mean', '/learn/practice/errors'),
    ],
  },
];

/** "Coming from": moving an app over from another library, one screen at a time. */
const comingFromGroup: SidebarItem = {
  text: 'Coming from',
    items: [
      page('One screen at a time', '/from/', [
        ['Keep it, or move', 'keep-or-move'],
        ['The walkthrough', 'walkthrough'],
        ['useSyncedPod()', 'bridge-in'],
      ]),
      page('Redux Toolkit', '/from/redux-toolkit'),
      page('Zustand', '/from/zustand'),
      page('Jotai', '/from/jotai'),
      page('MobX', '/from/mobx'),
      page('Valtio', '/from/valtio'),
      page('Recoil', '/from/recoil'),
      page('Context and useState', '/from/context'),
      page('Legend-State', '/from/legend-state'),
    ],
};

const reference: SidebarItem[] = [
  {
    text: 'Reference',
    items: [
      page('Every export on one page', '/reference/cheat-sheet', [
        ['Options by API', 'options-by-api'],
        ['Stability', 'stability'],
      ]),
      page('rocket-state', '/reference/core', [
        ['pod()', 'pod'],
        ['refPod()', 'refpod'],
        ['satellite()', 'satellite'],
        ['liftoff()', 'liftoff'],
        ['launchPods()', 'launchpods'],
        ['restorePods()', 'restorepods'],
        ['origin()', 'origin'],
        ['persist()', 'persist'],
      ]),
      page('rocket-state/react', '/reference/react', [
        ['usePodValue()', 'usepodvalue'],
        ['usePod()', 'usepod'],
        ['useRefPod()', 'userefpod'],
        ['useSyncedPod()', 'usesyncedpod'],
        ['useSatellite()', 'usesatellite'],
        ['<Satellite>', 'satellite'],
        ['<Satellite.Each>', 'satellite-each'],
      ]),
      page('rocket-state/async', '/reference/async', [
        ['asyncPod()', 'asyncpod'],
        ['onCancel()', 'oncancel'],
      ]),
      page('rocket-state/reducer', '/reference/reducer', [
        ['reducerPod()', 'reducerpod'],
        ['dispatch()', 'dispatch'],
        ['middleware', 'middleware'],
      ]),
      page('rocket-state/collections', '/reference/collections', [
        ['enableMapsAndSets()', 'enablemapsandsets'],
        ['Map pods', 'map-pods'],
        ['Set pods', 'set-pods'],
      ]),
      page('rocket-state/devtools', '/reference/devtools', [
        ['rocketStateReduxDevTools', 'rocketstatereduxdevtools'],
        ['broadcast()', 'broadcast'],
      ]),
      page('The MCP server', '/reference/mcp', [
        ['enable({ mcp })', 'mcp'],
        ['npx rocket-state mcp', 'command'],
        ['The tools', 'tools'],
      ]),
      page('rocket-state/adapters', '/reference/adapters', [
        ['rocketStateMcp', 'rocketstatemcp'],
        ['broadcast()', 'broadcast'],
        ['reportStore()', 'reportstore'],
        ['reportErrors()', 'reporterrors'],
        ['/redux', 'redux'],
        ['/zustand', 'zustand'],
        ['/mobx', 'mobx'],
        ['/valtio', 'valtio'],
        ['/jotai', 'jotai'],
        ['/recoil', 'recoil'],
        ['/legend-state', 'legend-state'],
        ['/xstate', 'xstate'],
        ['/tanstack-query', 'tanstack-query'],
        ['/react', 'react'],
      ]),
      page('Types', '/reference/types', [
        ['Pod shapes', 'pod-shapes'],
        ['Pod methods', 'pod-methods'],
        ['Options', 'pod-options'],
      ]),
      page('Caveats', '/reference/caveats', [
        ['Guarantees', 'guarantees'],
        ['Names and values', 'names-and-values'],
        ['Reset, persistence', 'reset-and-persistence'],
        ['Requests', 'requests'],
        ['React and tools', 'react-and-tools'],
      ]),
    ],
  },
];

/** Recipes: five apps and the patterns, in one group so the Engine's sidebar stays short. */
const recipesGroup: SidebarItem = {
  text: 'Recipes',
  items: [
    page('What is here', '/recipes/'),
    page('Five apps to copy from', '/recipes/apps', [
      ['React', 'react'],
      ['Reducers', 'react-reducers'],
      ['Node', 'node'],
      ['Next.js', 'nextjs'],
      ['React Native', 'react-native'],
    ]),
    page('Requests and server data', '/recipes/data', [
      ['cache by key', 'keyed-async-cache'],
      ['polling, retry', 'polling-and-retry'],
      ['load more', 'load-more'],
      ['optimistic', 'optimistic-update'],
      ['Suspense', 'suspense'],
    ]),
    page('Shaping and writing state', '/recipes/state', [
      ['drafts', 'draft-writes'],
      ['autosave', 'autosave-draft'],
      ['Map, Set', 'keyed-collections'],
      ['a pod per id', 'pod-family'],
      ['class store', 'class-store'],
      ['two-way', 'two-way-computed'],
      ['undo, redo', 'time-travel'],
    ]),
    page('Structure and tooling', '/recipes/structure', [
      ['change log', 'change-log'],
      ['middleware', 'intercepting-middleware'],
      ['persisted reducer', 'persisted-reducer'],
      ['migrations', 'versioned-storage'],
      ['scoped state', 'scoped-state'],
      ['deferred reads', 'deferred-reads'],
      ['Show, Switch', 'reactive-components'],
      ['observer', 'observer'],
    ]),
  ],
};

/**
 * The Engine arm is three parts with their own addresses (`/learn/`, `/from/`, `/recipes/`) and
 * one sidebar: the same groups in the same order on all three, with the part the reader is in
 * open and the other parts folded to their names. So a reader in "Coming from" sees that it sits
 * between the engine's pages and its recipes, and is one click from either.
 *
 * The first group stays Learn's "Start", whose first page is the start page of an older version
 * of the docs (`findStartPage` in `config.ts`).
 */
function engineSidebar(openPart: 'learn' | 'from' | 'recipes'): SidebarItem[] {
  const parts: Array<{ part: typeof openPart; groups: SidebarItem[] }> = [
    { part: 'learn', groups: learnGroups },
    { part: 'from', groups: [comingFromGroup] },
    { part: 'recipes', groups: [recipesGroup] },
  ];
  return parts.flatMap(({ part, groups }) =>
    groups.map((group) => ({ ...group, collapsed: part !== openPart })),
  );
}

/** One sidebar per arm, so each stays short enough to read at a glance. */
export const sidebar: DefaultTheme.Sidebar = {
  '/why/': why,
  '/agent/': agent,
  '/learn/': engineSidebar('learn'),
  '/from/': engineSidebar('from'),
  '/recipes/': engineSidebar('recipes'),
  '/reference/': reference,
  // (One sidebar per library, each in a file of its own under `sidebar/libraries/`)
  ...librarySidebars,
};

/**
 * The Libraries menu: the page that lists them all, then every library in the order every
 * picker shows them, each with its logo (`LibraryMenuLink`). Rocket State's entry leads to the
 * Engine.
 */
const libraryMenu: DefaultTheme.NavItemComponent[] = [
  { component: 'LibraryMenuLink', props: { isAll: true } },
  ...LIBRARIES.map((library) => ({ component: 'LibraryMenuLink', props: { id: library.id } })),
];

export const nav: DefaultTheme.NavItem[] = [
  { text: 'Why', link: '/why/', activeMatch: '^/why/' },
  { text: 'Agent', link: '/agent/', activeMatch: '^/agent/' },
  { text: 'Libraries', activeMatch: '^/libraries/', items: libraryMenu },
  { text: 'Engine', link: '/learn/quickstart', activeMatch: '^/(learn|from|recipes)/' },
  { text: 'Reference', link: '/reference/cheat-sheet', activeMatch: '^/reference/' },
];
