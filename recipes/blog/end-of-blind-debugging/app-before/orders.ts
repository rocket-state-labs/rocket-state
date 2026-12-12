// #region file
// orders.ts: the Orbit Supply orders, one Zustand store, reported to the MCP server as "Orders".
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { rocketStateMcp } from 'rocket-state/adapters';
import { zustandReporter } from 'rocket-state/adapters/zustand';

export interface Order {
  id: number;
  total: number;
}

interface Orders {
  orders: Order[];
  place: (total: number) => void;
}

export const useOrders = create<Orders>()(
  devtools(
    zustandReporter({ identify: 'Orders' })((set) => ({
      orders: [],
      place: (total) =>
        set(
          (state) => ({ orders: [...state.orders, { id: state.orders.length + 1, total }] }),
          false,
          'order/placed',
        ),
    })),
    { name: 'Orbit Supply' },
  ),
);

// #region session
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}
// #endregion session
// #endregion file
