// saved.ts: the new feature, "Saved for later". It is the only code in the app that uses a pod.
import { origin, pod, satellite } from 'rocket-state';

// #region pod
export const saved$ = pod({ items: [] as string[] }, { identify: 'SavedForLater' });

// The page's badge. A reaction with a label keeps it current: it re-runs when the list it read changes.
export const badge = { count: 0 };
satellite(
  () => {
    badge.count = saved$.items.get().length;
  },
  { identify: 'Saved badge' },
);

export const saveForLater = (id: string) => saved$.items.push(id, origin('SaveForLaterButton'));
// #endregion pod
export const takeOut = (id: string) =>
  saved$.items.remove((item) => item === id, origin('MoveToCartButton'));
