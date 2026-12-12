// agent-app.tsx: the Context provider's shop, rendered in a page, with the session on in
// development. `clickAdd()` is the user's click, played by whoever imports this file.
import { rootElement } from './dom.ts';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { rocketStateMcp } from 'rocket-state/adapters';
import { AddButton, CartBadge, ShopProvider } from './provider-app.tsx';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}

const root = createRoot(rootElement);
await act(async () =>
  root.render(
    <ShopProvider>
      <CartBadge />
      <AddButton />
    </ShopProvider>,
  ),
);
console.log(`screen: ${rootElement.textContent}`);

export async function clickAdd() {
  await act(async () => rootElement.querySelector('button')!.click());
  console.log(`screen: ${rootElement.textContent}`);
}
