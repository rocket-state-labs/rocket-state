// #region file
// The order summary's state: what the shopper chose. The page works the total out from it.
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { rocketStateMcp } from 'rocket-state/adapters';
import { zustandReporter } from 'rocket-state/adapters/zustand';

interface Order {
  quantity: number;
  express: boolean;
  note: string;
  detailsOpen: boolean;
  setExpress: (express: boolean) => void;
  saveNote: (note: string) => void;
  toggleDetails: () => void;
}

export const useOrder = create<Order>()(
  devtools(
    zustandReporter({ identify: 'Order' })((set) => ({
      quantity: 2,
      express: false,
      note: '',
      detailsOpen: false,
      setExpress: (express) => set({ express }, false, 'order/expressChanged'),
      saveNote: (note) => set({ note }, false, 'order/noteSaved'),
      toggleDetails: () =>
        set((order) => ({ detailsOpen: !order.detailsOpen }), false, 'order/detailsToggled'),
    })),
  ),
);

// Reporting is for development only. Our scripts pass the port in ROCKET_STATE_PORT, and
// nothing reports at all without it.
if (process.env.NODE_ENV !== 'production' && process.env.ROCKET_STATE_PORT) {
  rocketStateMcp.enable({ name: 'Orbit Supply', port: Number(process.env.ROCKET_STATE_PORT) });
}
// #endregion file
