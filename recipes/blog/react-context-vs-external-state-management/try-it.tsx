// #region file
// try-it.tsx: one Context holding two values, against pods carried by a Context. Counts the
// renders of one cart write. Run: npx tsx try-it.tsx   (needs react, react-dom, rocket-state, jsdom, tsx)
import type { ReactElement, ReactNode } from 'react';
import { JSDOM } from 'jsdom';

// A page for React to render into, made before React loads
const page = new JSDOM('<!doctype html><body></body>');
Object.assign(globalThis, {
  window: page.window,
  document: page.window.document,
  IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(globalThis, 'navigator', {
  value: page.window.navigator,
  configurable: true,
});

const { act, createContext, useContext, useMemo, useState } = await import('react');
const { createRoot } = await import('react-dom/client');
const { pod } = await import('rocket-state');
const { usePodValue } = await import('rocket-state/react');

const renders = { ThemeLabel: 0, CartBadge: 0 };

// #region compare
// A. One context holds an object. Every reader of it renders when any field changes.
const AppContext = createContext<{ theme: string; cartCount: number } | null>(null);
let addToCart = () => {};
function AppProvider({ children }: { children: ReactNode }) {
  const [theme] = useState('dark');
  const [cartCount, setCartCount] = useState(0);
  addToCart = () => setCartCount((count) => count + 1);
  const value = useMemo(() => ({ theme, cartCount }), [theme, cartCount]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
function CartBadgeFromContext() {
  renders.CartBadge += 1;
  return <span>{useContext(AppContext)!.cartCount}</span>;
}

// B. A context carries pods, which never change. Each reader reads one field.
const shop$ = pod({ theme: 'dark', cartCount: 0 });
const PodsContext = createContext(shop$);
function CartBadgeFromPods() {
  renders.CartBadge += 1;
  return <span>{usePodValue(useContext(PodsContext).cartCount)}</span>;
}
// #endregion compare

// The theme's readers, one for each setup: neither shows the cart
function ThemeLabelFromContext() {
  renders.ThemeLabel += 1;
  return <span>{useContext(AppContext)!.theme}</span>;
}
function ThemeLabelFromPods() {
  renders.ThemeLabel += 1;
  return <span>{usePodValue(useContext(PodsContext).theme)}</span>;
}

async function run(name: string, tree: ReactElement, write: () => void) {
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root.render(tree));
  renders.ThemeLabel = 0;
  renders.CartBadge = 0;
  await act(async () => write());
  console.log(
    `${name}: one cart write rendered ThemeLabel ${renders.ThemeLabel}x, CartBadge ${renders.CartBadge}x`,
  );
  await act(async () => root.unmount());
}

await run(
  'A, one context',
  <AppProvider>
    <ThemeLabelFromContext />
    <CartBadgeFromContext />
  </AppProvider>,
  () => addToCart(),
);
await run(
  'B, pods in a context',
  <PodsContext.Provider value={shop$}>
    <ThemeLabelFromPods />
    <CartBadgeFromPods />
  </PodsContext.Provider>,
  () => shop$.cartCount.set(1),
);
// #endregion file
