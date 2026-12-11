import type { SceneFixture } from '../fixtureRows';
import type { LibraryScene } from '../libraryScenes';
import fixture from '../fixtures/redux.json';

/** Redux Toolkit: a slice, a selector for the total, `reduxReporter()` last in the middleware. */
export const reduxScene: LibraryScene = {
  id: 'redux',
  fixture: fixture as SceneFixture,
  usesReduxDevTools: true,
  triage: {
    diagnosis: [
      'The click reached the state: ',
      { code: 'cart/itemAdded' },
      ' put one item in ',
      { code: 'Shop.cart.items' },
      '. The state is right and the screen is not, so the fault is in the badge.',
    ],
    badgeEdit: {
      file: 'CartBadge.tsx',
      removed: ['const count = store.getState().cart.items.length;'],
      added: ['const count = useSelector((state: ShopState) => state.cart.items.length);'],
    },
    fix: [
      'Fixed. It read ',
      { code: 'store.getState()' },
      ' while rendering, which never subscribes. It reads with ',
      { code: 'useSelector' },
      ' now.',
    ],
  },
  feature: {
    storeEdit: {
      file: 'cartSlice.ts',
      removed: [],
      added: [
        'couponApplied(state, action: PayloadAction<string>) {',
        'state.coupon = action.payload;',
      ],
    },
    verdict: [
      'Built and checked in the running app. ',
      { code: 'cart/couponApplied' },
      ' set ',
      { code: 'Shop.cart.coupon' },
      ', and the selector ',
      { code: 'total' },
      ' went from 40 to 36.',
    ],
  },
};
