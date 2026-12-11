// #region snippet
import { observable } from '@legendapp/state';
import { reportLegendObservable } from 'rocket-state/adapters/legend-state';

export const cart$ = observable({ items: [] as string[] });

reportLegendObservable(cart$, { identify: 'Cart' });
// #endregion snippet
