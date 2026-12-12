// variants.tsx: the same three values (theme, user name, cart count) held and shared seven ways.
// Each setup has a Provider and the three hooks the shared components read with. Setups 1 to 5
// are plain React; 6 uses Zustand, 7 Rocket State.
import {
  Profiler,
  createContext,
  memo,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';
import { pod } from 'rocket-state';
import { usePodValue } from 'rocket-state/react';

/** What a test does to the provider: the three writes, and a route change the value does not carry. */
export interface Controls {
  addToCart(): void;
  rename(name: string): void;
  toggleTheme(): void;
  navigate(): void;
}
export const sceneControls: { current: Controls | null } = { current: null };

interface ProviderProps {
  children: ReactNode;
  controls: { current: Controls | null };
}

export interface Variant {
  id: string;
  title: string;
  Provider: (props: ProviderProps) => ReactElement;
  useTheme(): string;
  useUserName(): string;
  useCartCount(): number;
  /** Wrap each reader in React.memo. */
  memoReaders?: boolean;
  /** The reader reads the value, then hands it to a React.memo child. */
  memoChild?: boolean;
}

const toggled = (theme: string) => (theme === 'dark' ? 'light' : 'dark');

/**
 * What the counts do to a provider, wired up once it has mounted: its three writes, and a route
 * change, which renders the provider for a reason its value does not carry.
 */
function useTestControls(controls: ProviderProps['controls'], writes: Omit<Controls, 'navigate'>) {
  const [, setRoute] = useState('/');
  useEffect(() => {
    controls.current = { ...writes, navigate: () => setRoute((route) => `${route}x`) };
  }, []);
}

// ---- Setups 1 to 4: one context holding an object -----------------------------------------------

interface AppValue {
  theme: string;
  userName: string;
  cartCount: number;
}
const AppContext = createContext<AppValue | null>(null);
const useApp = () => useContext(AppContext)!;

function oneContextProvider(memoizeValue: boolean) {
  return function AppProvider({ children, controls }: ProviderProps) {
    const [theme, setTheme] = useState('dark');
    const [userName, setUserName] = useState('Ada');
    const [cartCount, setCartCount] = useState(0);
    useTestControls(controls, {
      addToCart: () => setCartCount((count) => count + 1),
      rename: setUserName,
      toggleTheme: () => setTheme(toggled),
    });
    const build = (): AppValue => ({ theme, userName, cartCount });
    const memoized = useMemo(build, [theme, userName, cartCount]);
    const value = memoizeValue ? memoized : build();
    return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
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

function SplitProvider({ children, controls }: ProviderProps) {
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
  return (
    <ThemeContext.Provider value={theme}>
      <UserNameContext.Provider value={userName}>
        <CartCountContext.Provider value={cartCount}>{children}</CartCountContext.Provider>
      </UserNameContext.Provider>
    </ThemeContext.Provider>
  );
  // #endregion split
}

// ---- Setup 6: a Zustand store, made by the provider and carried by a context ------------------------

interface Shop {
  theme: string;
  userName: string;
  cartCount: number;
}
const createShopStore = () =>
  createStore<Shop>()(() => ({ theme: 'dark', userName: 'Ada', cartCount: 0 }));
const ShopStoreContext = createContext<StoreApi<Shop> | null>(null);
const useShop = <Selected,>(select: (shop: Shop) => Selected) =>
  useStore(useContext(ShopStoreContext)!, select);

function ZustandProvider({ children, controls }: ProviderProps) {
  const [store] = useState(createShopStore);
  useTestControls(controls, {
    addToCart: () => store.setState((shop) => ({ cartCount: shop.cartCount + 1 })),
    rename: (name) => store.setState({ userName: name }),
    toggleTheme: () => store.setState((shop) => ({ theme: toggled(shop.theme) })),
  });
  return <ShopStoreContext.Provider value={store}>{children}</ShopStoreContext.Provider>;
}

// ---- Setup 7: Rocket State pods, made by the provider and carried by a context ----------------------

// #region pods
// 7. Pods carried by a context: the context's value is the pods, and it never changes
const createShopPods = () => pod<Shop>({ theme: 'dark', userName: 'Ada', cartCount: 0 });
const ShopPodsContext = createContext<ReturnType<typeof createShopPods> | null>(null);
const useCartCount = () => usePodValue(useContext(ShopPodsContext)!.cartCount);

function PodsProvider({ children, controls }: ProviderProps) {
  const [shop$] = useState(createShopPods); // one set of pods for each provider
  useTestControls(controls, {
    addToCart: () => shop$.cartCount.set((count) => count + 1),
    rename: (name) => shop$.userName.set(name),
    toggleTheme: () => shop$.theme.set(toggled),
  });
  return <ShopPodsContext.Provider value={shop$}>{children}</ShopPodsContext.Provider>;
}
// #endregion pods

export const variants: Variant[] = [
  {
    id: '1',
    title: 'One context, value built in render',
    Provider: oneContextProvider(false),
    ...oneContextHooks,
  },
  {
    id: '2',
    title: 'One context, value in useMemo',
    Provider: oneContextProvider(true),
    ...oneContextHooks,
  },
  {
    id: '3',
    title: 'One context, useMemo, and React.memo on the readers',
    Provider: oneContextProvider(true),
    ...oneContextHooks,
    memoReaders: true,
  },
  {
    id: '4',
    title: 'One context, useMemo, the reader hands the value to a React.memo child',
    Provider: oneContextProvider(true),
    ...oneContextHooks,
    memoChild: true,
  },
  {
    id: '5',
    title: 'Split contexts: one per value',
    Provider: SplitProvider,
    useTheme: () => useContext(ThemeContext),
    useUserName: () => useContext(UserNameContext),
    useCartCount: () => useContext(CartCountContext),
  },
  {
    id: '6',
    title: 'Zustand store per provider, carried by a context, read with selectors',
    Provider: ZustandProvider,
    useTheme: () => useShop((shop) => shop.theme),
    useUserName: () => useShop((shop) => shop.userName),
    useCartCount: () => useShop((shop) => shop.cartCount),
  },
  {
    id: '7',
    title: 'Rocket State pods per provider, carried by a context, read by field',
    Provider: PodsProvider,
    useTheme: () => usePodValue(useContext(ShopPodsContext)!.theme),
    useUserName: () => usePodValue(useContext(ShopPodsContext)!.userName),
    useCartCount,
  },
];

// ---- What every setup renders, and the two counts ----------------------------------------------------

export const READERS = ['ThemeLabel', 'UserName', 'CartBadge'] as const;
export const FOOTER = 'Footer (reads nothing)';

/** Renders after the first, as <Profiler> reports them: a count, never a time. */
export const renderCounts: Record<string, number> = {};
/** A second count: how many times each reader's own body ran. It must agree with <Profiler>'s. */
export const bodyRuns: Record<string, number> = {};

export function resetCounts() {
  for (const name of Object.keys(renderCounts)) renderCounts[name] = 0;
  for (const name of Object.keys(bodyRuns)) bodyRuns[name] = 0;
}

function Counted({ id, children }: { id: string; children: ReactNode }) {
  renderCounts[id] ??= 0;
  return (
    <Profiler
      id={id}
      onRender={(_id, phase) => {
        if (phase === 'update') renderCounts[id] += 1;
      }}
    >
      {children}
    </Profiler>
  );
}

const MemoText = memo(function MemoText({ id, label }: { id: string; label: string }) {
  return (
    <Counted id={`${id} (memo child)`}>
      <span>{label}</span>
    </Counted>
  );
});

function Footer() {
  return <footer>Orbit Supply</footer>;
}

/** The page every setup renders: three readers that show one value each, and a footer that reads none. */
export function Scene({ variant }: { variant: Variant }) {
  const show = (id: string, label: string) => {
    bodyRuns[id] = (bodyRuns[id] ?? 0) + 1;
    return variant.memoChild ? <MemoText id={id} label={label} /> : <span>{label}</span>;
  };
  const reader = (component: () => ReactElement) =>
    variant.memoReaders ? memo(component) : component;
  const ThemeLabel = reader(() => show('ThemeLabel', `theme: ${variant.useTheme()}`));
  const UserName = reader(() => show('UserName', `user: ${variant.useUserName()}`));
  const CartBadge = reader(() => show('CartBadge', `cart: ${variant.useCartCount()}`));
  return (
    <variant.Provider controls={sceneControls}>
      <main>
        <Counted id="ThemeLabel">
          <ThemeLabel />
        </Counted>
        <Counted id="UserName">
          <UserName />
        </Counted>
        <Counted id="CartBadge">
          <CartBadge />
        </Counted>
        <Counted id={FOOTER}>
          <Footer />
        </Counted>
      </main>
    </variant.Provider>
  );
}
