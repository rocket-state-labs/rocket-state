// stuck-button-fixed.mjs: an "Add to cart" button that says "Saving..." while the cart is saved, and a
// save that fails. jsdom stands in for the browser (a real DOM, a real click) and `saveCart` for
// the server: it answers 503 and keeps the request log a browser tool's network listing would show.
import { JSDOM } from 'jsdom';

const page = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost:5173/' });
Object.assign(globalThis, { window: page.window, document: page.window.document });

// React is imported once the page exists, so that react-dom finds it
const { createElement } = await import('react');
const { flushSync } = await import('react-dom');
const { createRoot } = await import('react-dom/client');
const { create } = await import('zustand');
const { devtools } = await import('zustand/middleware');
const { rocketStateMcp } = await import('rocket-state/adapters');
const { zustandReporter } = await import('rocket-state/adapters/zustand');

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

// The stand-in server: it always answers 503
const requestLog = [];
async function saveCart(item) {
  await new Promise((resolve) => setTimeout(resolve, 50));
  requestLog.push(`POST /api/cart ${JSON.stringify({ item })} -> 503`);
  throw new Error('503');
}

/** @typedef {{ items: string[], status: 'idle' | 'saving', add: (item: string) => Promise<void> }} Cart */

const useCart = create()(
  devtools(
    zustandReporter({ identify: 'Cart' })(
      /** @returns {Cart} */
      (set, get) => ({
        items: [],
        status: 'idle',
        // #region add
        add: async (item) => {
          set({ status: 'saving' }, false, 'cart/saving');
          try {
            await saveCart(item);
            set({ items: [...get().items, item], status: 'idle' }, false, 'cart/saved');
          } catch {
            set({ status: 'idle' }, false, 'cart/saveFailed');
          }
        },
        // #endregion add
      }),
    ),
  ),
);

function AddButton() {
  const status = useCart((cart) => cart.status);
  const add = useCart((cart) => cart.add);
  const label = status === 'saving' ? 'Saving...' : 'Add to cart';
  return createElement(
    'button',
    { disabled: status === 'saving', onClick: () => add('fuel-cell') },
    label,
  );
}

const root = createRoot(document.getElementById('root') ?? document.body);
flushSync(() => root.render(createElement(AddButton)));

// What the browser shows, and what its network listing shows
const button = () => document.querySelector('button');
const screen = () =>
  `screen: button "${button()?.textContent}"${button()?.disabled ? ' (disabled)' : ''}`;
console.log(screen());

/** The user clicks "Add to cart"; two hundred milliseconds later, the screen and the request log. */
export async function clickAddToCart() {
  button()?.click();
  await new Promise((resolve) => setTimeout(resolve, 200));
  console.log(screen());
  for (const request of requestLog) console.log(`network: ${request}`);
}
