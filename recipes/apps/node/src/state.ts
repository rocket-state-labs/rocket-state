import { launchPods, origin, persist, pod, satellite, type Origin } from 'rocket-state';
import { asyncPod, onCancel } from 'rocket-state/async';
import { fileStorage } from './fileStorage.ts';

export interface Order {
  id: number;
  sku: string;
  quantity: number;
  status: 'open' | 'shipped';
}

// #region snippet
// State of a long-running process: the orders, kept in ./data/orders.json across
// restarts. Module-level pods are shared by every request of this process, which is
// exactly what a service's own state should be (never put one user's data here).
export const orders$ = pod<{ list: Order[]; nextId: number }>(
  { list: [], nextId: 1 },
  { identify: 'Orders', persist: persist({ key: 'orders', storage: fileStorage('./data') }) },
);

// Derived on demand, cached until an order changes
export const stats$ = pod(
  () => {
    const list = orders$.list.get();
    return {
      open: list.filter((order) => order.status === 'open').length,
      shipped: list.filter((order) => order.status === 'shipped').length,
      units: list.reduce((sum, order) => sum + order.quantity, 0),
    };
  },
  { identify: 'Order stats' },
);

// A reaction: runs when the number of open orders changes, and only then
satellite(
  () => {
    const open = stats$.open.get();
    if (open > 5) {
      console.warn(`[alert] ${open} orders are waiting to ship`);
    }
  },
  { identify: 'Backlog alert' },
);
// #endregion snippet

/** Each write names the route it came from: that is what an agent sees as the origin. */
export function placeOrder(sku: string, quantity: number, from: Origin): Order {
  const order: Order = { id: orders$.nextId.peek(), sku, quantity, status: 'open' };
  launchPods(() => {
    orders$.list.push(order);
    orders$.nextId.set(order.id + 1);
  }, from);
  return order;
}

export function shipOrder(id: number, from: Origin): boolean {
  const index = orders$.list.peek().findIndex((order) => order.id === id);
  if (index < 0) {
    return false;
  }
  orders$.list[index].status.set('shipped', from);
  return true;
}

/** An upstream service, polled: only the newest answer is kept, and a slow one is aborted. */
export const exchangeRate$ = asyncPod(
  async (currency: string) => {
    const controller = new AbortController();
    onCancel(() => controller.abort());
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (controller.signal.aborted) {
      throw new Error('aborted');
    }
    return { currency, rate: 1 + (Date.now() % 100) / 1000 };
  },
  { initialArgs: ['EUR'], identify: 'Exchange rate' },
);

export function startPolling(intervalMs = 30_000): () => void {
  const timer = setInterval(() => void exchangeRate$.refetch(origin('rate poller')), intervalMs);
  return () => clearInterval(timer);
}
