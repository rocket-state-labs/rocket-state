// #region file
// try-it.mjs: one Context holding two values, against pods carried by a Context. Counts the
// renders of one cart write. Run: node try-it.mjs   (needs react, react-dom, rocket-state, jsdom)
import { JSDOM } from 'jsdom';

const page = new JSDOM('<!doctype html>');
Object.assign(globalThis, {
  window: page.window,
  document: page.window.document,
  IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(globalThis, 'navigator', {
  value: page.window.navigator,
  configurable: true,
});

const { act, createContext, createElement, useContext, useMemo, useState } = await import('react');
const { createRoot } = await import('react-dom/client');
const { pod } = await import('rocket-state');
const { usePodValue } = await import('rocket-state/react');

const renders = { ThemeLabel: 0, CartBadge: 0 };

// #region compare
// A. One context holds an object. Every reader of it renders when any field changes.
const AppContext = createContext({ theme: 'dark', cartCount: 0 });
let addToCart = () => {};
function AppProvider({ children = null }) {
  const [theme] = useState('dark');
  const [cartCount, setCount] = useState(0);
  addToCart = () => setCount((count) => count + 1);
  const value = useMemo(() => ({ theme, cartCount }), [theme, cartCount]);
  return createElement(AppContext.Provider, { value }, children);
}
function CartBadgeFromContext() {
  renders.CartBadge += 1;
  return createElement('span', null, useContext(AppContext).cartCount);
}

// B. A context carries pods, which never change. Each reader reads one field.
const shop$ = pod({ theme: 'dark', cartCount: 0 });
const PodsContext = createContext(shop$);
function CartBadgeFromPods() {
  renders.CartBadge += 1;
  return createElement('span', null, usePodValue(useContext(PodsContext).cartCount));
}
// #endregion compare

// The theme's readers, one for each setup: neither shows the cart
function ThemeLabelFromContext() {
  renders.ThemeLabel += 1;
  return createElement('span', null, useContext(AppContext).theme);
}
function ThemeLabelFromPods() {
  renders.ThemeLabel += 1;
  return createElement('span', null, usePodValue(useContext(PodsContext).theme));
}

async function run(name, page, addToCart) {
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root.render(page));
  renders.ThemeLabel = 0;
  renders.CartBadge = 0;
  await act(async () => addToCart());
  console.log(
    `${name}: one cart write rendered ThemeLabel ${renders.ThemeLabel}x, CartBadge ${renders.CartBadge}x`,
  );
  await act(async () => root.unmount());
}

await run(
  'A, one context',
  createElement(
    AppProvider,
    null,
    createElement(ThemeLabelFromContext),
    createElement(CartBadgeFromContext),
  ),
  () => addToCart(),
);
await run(
  'B, pods in a context',
  createElement(
    PodsContext.Provider,
    { value: shop$ },
    createElement(ThemeLabelFromPods),
    createElement(CartBadgeFromPods),
  ),
  () => shop$.cartCount.set(1),
);
// #endregion file
