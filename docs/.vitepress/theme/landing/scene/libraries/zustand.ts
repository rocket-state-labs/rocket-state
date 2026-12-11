import type { SceneFixture } from '../fixtureRows';
import type { LibraryScene } from '../libraryScenes';
import fixture from '../fixtures/zustand.json';

/** Zustand: one store, `zustandReporter()` inside the `devtools` middleware. */
export const zustandScene: LibraryScene = {
  id: 'zustand',
  fixture: fixture as SceneFixture,
  usesReduxDevTools: true,
  triage: {
    diagnosis: [
      'The click reached the state: ',
      { code: 'addItem' },
      ' put one item in ',
      { code: 'Cart.items' },
      '. The state is right and the screen is not, so the fault is in the badge.',
    ],
    badgeEdit: {
      file: 'CartBadge.tsx',
      removed: ['const count = useCart.getState().items.length;'],
      added: ['const count = useCart((state) => state.items.length);'],
    },
    fix: [
      'Fixed. It read ',
      { code: 'useCart.getState()' },
      ', which never subscribes. It selects the count with ',
      { code: 'useCart' },
      ' now.',
    ],
  },
  feature: {
    storeEdit: {
      file: 'useCart.ts',
      removed: [],
      added: ["applyCoupon: (code) => set({ coupon: code }, false, 'applyCoupon'),"],
    },
    verdict: [
      'Built and checked in the running app. ',
      { code: 'applyCoupon' },
      ' set ',
      { code: 'Cart.coupon' },
      ' to ',
      { code: '"ORBIT10"' },
      ', and the total on the page reads $36.00.',
    ],
  },
};
