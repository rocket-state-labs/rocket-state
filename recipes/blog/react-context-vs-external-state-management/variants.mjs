// variants.mjs: the same three values (theme, user name, cart count) held and shared seven ways.
// Each setup has a Provider and the three hooks the shared components read with. Setups 1 to 5
// are plain React; 6 uses Zustand, 7 Rocket State. Written with createElement, so plain Node runs
// it with no build step.
import {
  Profiler,
  createContext,
  createElement,
  memo,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { createStore, useStore } from 'zustand';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

/** What a test does to the provider: the three writes, and a route change the value does not carry. */
export const sceneControls = {
  current: { addToCart() {}, rename(_name) {}, toggleTheme() {}, navigate() {} },
};

const toggled = (theme) => (theme === 'dark' ? 'light' : 'dark');

/**
 * What the counts do to a provider, wired up once it has mounted: its three writes, and a route
 * change, which renders the provider for a reason its value does not carry.
 */
function useTestControls(controls, writes) {
  const [, setRoute] = useState('/');
  useEffect(() => {
    controls.current = { ...writes, navigate: () => setRoute((route) => `${route}x`) };
  }, []);
}

// ---- Setups 1 to 4: one context holding an object -----------------------------------------------

const AppContext = createContext({ theme: 'dark', userName: 'Ada', cartCount: 0 });
const useApp = () => useContext(AppContext);

function oneContextProvider(memoizeValue) {
  return function AppProvider({ children = null, controls }) {
    const [theme, setTheme] = useState('dark');
    const [userName, setUserName] = useState('Ada');
    const [cartCount, setCartCount] = useState(0);
    useTestControls(controls, {
      addToCart: () => setCartCount((count) => count + 1),
      rename: setUserName,
      toggleTheme: () => setTheme(toggled),
    });
    const build = () => ({ theme, userName, cartCount });
    const memoized = useMemo(build, [theme, userName, cartCount]);
    const value = memoizeValue ? memoized : build();
    return createElement(AppContext.Provider, { value }, children);
  };
}

const oneContextHooks = {
  useTheme: () => useApp().theme,
  useUserName: () => useApp().userName,
  useCartCount: () => useApp().cartCount,
};

// ---- Setup 5: one context for each value ----------------------------------------------------------

const ThemeContext = createContext('dark');
const UserNameContext = createContext('');
const CartCountContext = createContext(0);

function SplitProvider({ children = null, controls }) {
  const [theme, setTheme] = useState('dark');
  const [userName, setUserName] = useState('Ada');
  const [cartCount, setCartCount] = useState(0);
  useTestControls(controls, {
    addToCart: () => setCartCount((count) => count + 1),
    rename: setUserName,
    toggleTheme: () => setTheme(toggled),
  });
  // #region split
  // 5. Split contexts: one provider for each value
  return createElement(
    ThemeContext.Provider,
    { value: theme },
    createElement(
      UserNameContext.Provider,
      { value: userName },
      createElement(CartCountContext.Provider, { value: cartCount }, children),
    ),
  );
  // #endregion split
}

// ---- Setup 6: a Zustand store, made by the provider and carried by a context ------------------------

const createShopStore = () => createStore(() => ({ theme: 'dark', userName: 'Ada', cartCount: 0 }));
const ShopStoreContext = createContext(createShopStore());
const useShop = (select) => useStore(useContext(ShopStoreContext), select);

function ZustandProvider({ children = null, controls }) {
  const [store] = useState(createShopStore);
  useTestControls(controls, {
    addToCart: () => store.setState((shop) => ({ cartCount: shop.cartCount + 1 })),
    rename: (name) => store.setState({ userName: name }),
    toggleTheme: () => store.setState((shop) => ({ theme: toggled(shop.theme) })),
  });
  return createElement(ShopStoreContext.Provider, { value: store }, children);
}

// ---- Setup 7: Rocket State pods, made by the provider and carried by a context ----------------------

// #region pods
// 7. Pods carried by a context: the context's value is the pods, and it never changes
const createShopPods = () => pod({ theme: 'dark', userName: 'Ada', cartCount: 0 });
const ShopPodsContext = createContext(createShopPods());
const useCartCount = () => usePodValue(useContext(ShopPodsContext).cartCount);

function PodsProvider({ children = null, controls }) {
  const [shop$] = useState(createShopPods); // one set of pods for each provider
  useTestControls(controls, {
    addToCart: () => shop$.cartCount.set((count) => count + 1),
    rename: (name) => shop$.userName.set(name),
    toggleTheme: () => shop$.theme.set(toggled),
  });
  return createElement(ShopPodsContext.Provider, { value: shop$ }, children);
}
// #endregion pods

export const variants = [
  {
    id: '1',
    title: 'One context, value built in render',
    Provider: oneContextProvider(false),
    ...oneContextHooks,
    memoReaders: false,
    memoChild: false,
  },
  {
    id: '2',
    title: 'One context, value in useMemo',
    Provider: oneContextProvider(true),
    ...oneContextHooks,
    memoReaders: false,
    memoChild: false,
  },
  {
    id: '3',
    title: 'One context, useMemo, and React.memo on the readers',
    Provider: oneContextProvider(true),
    ...oneContextHooks,
    memoReaders: true,
    memoChild: false,
  },
  {
    id: '4',
    title: 'One context, useMemo, the reader hands the value to a React.memo child',
    Provider: oneContextProvider(true),
    ...oneContextHooks,
    memoReaders: false,
    memoChild: true,
  },
  {
    id: '5',
    title: 'Split contexts: one per value',
    Provider: SplitProvider,
    useTheme: () => useContext(ThemeContext),
    useUserName: () => useContext(UserNameContext),
    useCartCount: () => useContext(CartCountContext),
    memoReaders: false,
    memoChild: false,
  },
  {
    id: '6',
    title: 'Zustand store per provider, carried by a context, read with selectors',
    Provider: ZustandProvider,
    useTheme: () => useShop((shop) => shop.theme),
    useUserName: () => useShop((shop) => shop.userName),
    useCartCount: () => useShop((shop) => shop.cartCount),
    memoReaders: false,
    memoChild: false,
  },
  {
    id: '7',
    title: 'Rocket State pods per provider, carried by a context, read by field',
    Provider: PodsProvider,
    useTheme: () => usePodValue(useContext(ShopPodsContext).theme),
    useUserName: () => usePodValue(useContext(ShopPodsContext).userName),
    useCartCount,
    memoReaders: false,
    memoChild: false,
  },
];

// ---- What every setup renders, and the two counts ----------------------------------------------------

export const READERS = ['ThemeLabel', 'UserName', 'CartBadge'];
export const FOOTER = 'Footer (reads nothing)';

/** Renders after the first, as <Profiler> reports them: a count, never a time. */
export const renderCounts = {};
/** A second count: how many times each reader's own body ran. It must agree with <Profiler>'s. */
export const bodyRuns = {};

export function resetCounts() {
  for (const name of Object.keys(renderCounts)) renderCounts[name] = 0;
  for (const name of Object.keys(bodyRuns)) bodyRuns[name] = 0;
}

function Counted({ id, children = null }) {
  renderCounts[id] ??= 0;
  const onRender = (_id, phase) => {
    if (phase === 'update') renderCounts[id] += 1;
  };
  return createElement(Profiler, { id, onRender }, children);
}

/** @param {{ id: string, label: string }} props */
function Text({ id, label }) {
  return createElement(Counted, { id: `${id} (memo child)` }, createElement('span', null, label));
}
const MemoText = memo(Text);

function Footer() {
  return createElement('footer', null, 'Orbit Supply');
}

/** The page every setup renders: three readers that show one value each, and a footer that reads none. */
export function Scene({ variant }) {
  const show = (id, label) => {
    bodyRuns[id] = (bodyRuns[id] ?? 0) + 1;
    return variant.memoChild
      ? createElement(MemoText, { id, label })
      : createElement('span', null, label);
  };
  const reader = (component) => (variant.memoReaders ? memo(component) : component);
  const ThemeLabel = reader(() => show('ThemeLabel', `theme: ${variant.useTheme()}`));
  const UserName = reader(() => show('UserName', `user: ${variant.useUserName()}`));
  const CartBadge = reader(() => show('CartBadge', `cart: ${variant.useCartCount()}`));
  return createElement(
    variant.Provider,
    { controls: sceneControls },
    createElement(
      'main',
      null,
      createElement(Counted, { id: 'ThemeLabel' }, createElement(ThemeLabel)),
      createElement(Counted, { id: 'UserName' }, createElement(UserName)),
      createElement(Counted, { id: 'CartBadge' }, createElement(CartBadge)),
      createElement(Counted, { id: FOOTER }, createElement(Footer)),
    ),
  );
}
