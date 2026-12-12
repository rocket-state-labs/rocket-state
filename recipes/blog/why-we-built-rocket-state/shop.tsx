// shop.tsx: the cart's page. A line with the total and the shipping fee, and two buttons. Each
// time it is drawn or clicked it prints what the line shows: that is "the screen".
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { usePodValue } from 'rocket-state/react';
import { newRoot } from './dom.ts';

type Cart = typeof import('./cart.ts');

export interface Shop {
  /** Clicks a button (`#add-fuel`, `#add-antenna`), then prints the screen. */
  click: (button: string) => Promise<void>;
  /** What the line shows now: `Total $50, shipping $5.00`. */
  screen: () => string;
}

export async function openShop({ addToCart, shipping$, total$ }: Cart): Promise<Shop> {
  // #region enable
  if (process.env.NODE_ENV !== 'production') {
    rocketStateReduxDevTools.enable({
      name: 'Orbit Supply',
      mcp: { port: Number(process.env.ROCKET_STATE_PORT ?? 7717) },
    });
  }
  // #endregion enable

  function TotalLabel() {
    return <span>${usePodValue(total$)}</span>;
  }
  function ShippingLabel() {
    return <span>${usePodValue(shipping$.fee)}.00</span>;
  }
  function Page() {
    return (
      <main>
        <p id="summary">
          Total <TotalLabel />, shipping <ShippingLabel />
        </p>
        <button id="add-fuel" onClick={() => addToCart({ id: 'fuel-cell', price: 30 })}>
          Add fuel cell
        </button>
        <button id="add-antenna" onClick={() => addToCart({ id: 'antenna', price: 20 })}>
          Add antenna
        </button>
      </main>
    );
  }

  const element = newRoot();
  const root = createRoot(element);
  await act(async () => root.render(<Page />));
  const screen = () => element.querySelector('#summary')?.textContent ?? '';
  console.log(screen());

  return {
    screen,
    async click(button) {
      await act(async () => {
        element.querySelector<HTMLButtonElement>(button)?.click();
      });
      console.log(screen());
    },
  };
}
