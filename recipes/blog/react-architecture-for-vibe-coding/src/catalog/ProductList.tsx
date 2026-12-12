// catalog/ProductList.tsx: shows the products. It does not know the cart exists.
import { Satellite } from 'rocket-state/react';
import { catalog$ } from './state.ts';

export function ProductList({ onAdd }: { onAdd: (productId: string) => void }) {
  return (
    <ul>
      <Satellite.Each pod={catalog$.data} keyExtractor={(product) => product.id}>
        {(product$) => (
          <li>
            <Satellite>{product$.name}</Satellite>
            <button onClick={() => onAdd(product$.id.peek())}>Add</button>
          </li>
        )}
      </Satellite.Each>
    </ul>
  );
}
