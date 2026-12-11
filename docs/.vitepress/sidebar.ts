import type { DefaultTheme } from 'vitepress';

type SidebarItem = DefaultTheme.SidebarItem;

/**
 * One page in the sidebar. `typed` lists the things a developer types that the
 * page documents: each becomes a small chip under the page title, linking to the
 * heading that documents it. The page title says what problem is solved; the chips
 * say with what, so both questions are answered without opening the page.
 */
function page(title: string, link: string, typed: Array<[label: string, anchor: string]> = []) {
  const item: SidebarItem = { text: title, link };
  if (typed.length > 0) {
    item.items = typed.map(([label, anchor]) => ({
      text: `<code>${escapeHtml(label)}</code>`,
      link: `${link}#${anchor}`,
    }));
  }
  return item;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const why: SidebarItem[] = [
  {
    text: 'Why Rocket State',
    items: [
      page('The case for it', '/why/'),
      page('Speed, memory and startup', '/why/speed'),
      page('Bundle size', '/why/bundle-size'),
      page('Feature comparison', '/why/comparison'),
      page('React 16.8 to 19', '/why/react-compatibility'),
      page('Every release of every library, tested', '/why/adapter-compatibility'),
      page('Trade-offs, and why', '/why/trade-offs'),
      page('Questions people ask', '/why/faq'),
      page('The full benchmark report', '/why/report'),
    ],
  },
];

const learn: SidebarItem[] = [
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
    // The promise of the home page, straight after the first steps
    text: 'See what your state does',
    items: [
      page('Let a coding agent see your state', '/learn/practice/mcp', [
        ['enable({ mcp })', 'mcp-option'],
        ['npx rocket-state mcp', 'the-server'],
        ['The tools', 'tools'],
        ['broadcast()', 'broadcast'],
      ]),
      page('Keep your state library, get the MCP server', '/learn/practice/adapters', [
        ['rocketStateMcp', 'rocketstatemcp'],
        ['Connect a store', 'connect'],
        ['reportStore()', 'reportstore'],
        ['reportErrors()', 'reporterrors'],
        ['Alongside pods', 'alongside-pods'],
        ['broadcast()', 'broadcast'],
      ]),
      page('Debug with Redux DevTools', '/learn/practice/devtools', [
        ['identify', 'identify'],
        ['rocketStateReduxDevTools', 'rocketstatereduxdevtools'],
        ['broadcast()', 'broadcast'],
      ]),
      page('Name where a change came from', '/learn/practice/origin', [['origin()', 'origin']]),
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

const comingFrom: SidebarItem[] = [
  {
    text: 'Coming from',
    items: [
      page('One screen at a time', '/from/', [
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
  },
];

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

const recipes: SidebarItem[] = [
  {
    text: 'Recipes',
    items: [page('What is here', '/recipes/')],
  },
  {
    text: 'Apps',
    items: [
      page('Five apps to copy from', '/recipes/apps', [
        ['React', 'react'],
        ['Reducers', 'react-reducers'],
        ['Node', 'node'],
        ['Next.js', 'nextjs'],
        ['React Native', 'react-native'],
      ]),
    ],
  },
  {
    text: 'Patterns',
    items: [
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
  },
];

/** One sidebar per top-level section, so each stays short enough to read at a glance. */
export const sidebar: DefaultTheme.Sidebar = {
  '/why/': why,
  '/learn/': learn,
  '/from/': comingFrom,
  '/reference/': reference,
  '/recipes/': recipes,
};

export const nav: DefaultTheme.NavItem[] = [
  { text: 'Why', link: '/why/', activeMatch: '^/why/' },
  { text: 'Learn', link: '/learn/quickstart', activeMatch: '^/learn/' },
  { text: 'Coming from', link: '/from/', activeMatch: '^/from/' },
  { text: 'Reference', link: '/reference/cheat-sheet', activeMatch: '^/reference/' },
  { text: 'Recipes', link: '/recipes/', activeMatch: '^/recipes/' },
];
