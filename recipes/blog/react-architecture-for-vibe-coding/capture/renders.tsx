// Which pieces of the slice render when the cart changes: the real components in jsdom, under
// act(), with a <Profiler> around each counting the commits that touched it. Counts only, never
// timings. Each step is printed as one line of JSON.
import '../domSetup.ts';
import { act, Profiler, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ProductList } from '../src/catalog/ProductList.tsx';
import { catalog$ } from '../src/catalog/state.ts';
import { CartBadge } from '../src/cart/CartBadge.tsx';
import { CartPanel } from '../src/cart/CartPanel.tsx';
import { addToCart, setQuantity } from '../src/cart/state.ts';
import { CartTotal } from '../src/checkout/CartTotal.tsx';
import { signIn } from '../src/session/state.ts';

const counts: Record<string, number> = { ProductList: 0, CartBadge: 0, CartPanel: 0, CartTotal: 0 };

function Profiled({ id, children }: { id: string; children: ReactNode }) {
  return (
    <Profiler id={id} onRender={() => (counts[id] += 1)}>
      {children}
    </Profiler>
  );
}

export async function play(): Promise<void> {
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify([
        { id: 'fuel-cell', name: 'Fuel cell', priceInCents: 4000 },
        { id: 'antenna', name: 'Antenna', priceInCents: 1500 },
      ]),
    );
  const root = createRoot(document.getElementById('root') as HTMLElement);
  await act(async () => {
    await catalog$.fetch();
    root.render(
      <main>
        <Profiled id="CartBadge">
          <CartBadge />
        </Profiled>
        <Profiled id="ProductList">
          <ProductList onAdd={addToCart} />
        </Profiled>
        <Profiled id="CartPanel">
          <CartPanel />
        </Profiled>
        <Profiled id="CartTotal">
          <CartTotal />
        </Profiled>
      </main>,
    );
  });

  async function step(name: string, work: () => void): Promise<void> {
    for (const key of Object.keys(counts)) counts[key] = 0;
    await act(async () => work());
    console.log(JSON.stringify({ step: name, ...counts }));
  }

  await step('add fuel cell (new line)', () => addToCart('fuel-cell'));
  await step('add fuel cell again (quantity 1 to 2)', () => addToCart('fuel-cell'));
  await step('add antenna (new line)', () => addToCart('antenna'));
  await step('antenna quantity to 3', () => setQuantity('antenna', 3));
  await step('sign in (another feature)', () => signIn('ada', 'secret-value'));
}
