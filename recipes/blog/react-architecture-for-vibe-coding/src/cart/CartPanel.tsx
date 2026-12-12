// cart/CartPanel.tsx: one row per line. Changing one line's quantity renders that row.
import type { ReadonlyPod } from 'rocket-state';
import { Satellite } from 'rocket-state/react';
import { catalog$ } from '../catalog/state.ts';
import { cart$, setQuantity, type CartLine } from './state.ts';

function CartRow({ line$ }: { line$: ReadonlyPod<CartLine> }) {
  const changeBy = (step: number) =>
    setQuantity(line$.productId.peek(), line$.quantity.peek() + step);
  return (
    <li>
      <Satellite>
        {() =>
          catalog$.data.get()?.find((product) => product.id === line$.productId.get())?.name ??
          line$.productId.get()
        }
      </Satellite>{' '}
      x <Satellite>{line$.quantity}</Satellite>
      <button onClick={() => changeBy(1)}>+</button>
      <button onClick={() => changeBy(-1)}>-</button>
    </li>
  );
}

export function CartPanel() {
  return (
    <ul>
      <Satellite.Each pod={cart$.lines} keyExtractor={(line) => line.productId}>
        {(line$) => <CartRow line$={line$} />}
      </Satellite.Each>
    </ul>
  );
}
