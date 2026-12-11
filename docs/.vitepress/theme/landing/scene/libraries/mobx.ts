import type { SceneFixture } from '../fixtureRows';
import type { LibraryScene } from '../libraryScenes';
import fixture from '../fixtures/mobx.json';

/** MobX: a store class, its `total` reported with the adapter's `computeds`. */
export const mobxScene: LibraryScene = {
  id: 'mobx',
  fixture: fixture as SceneFixture,
  usesReduxDevTools: false,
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
      removed: ['function CartBadge() {'],
      added: ['const CartBadge = observer(function CartBadge() {'],
    },
    fix: [
      'Fixed. It read ',
      { code: 'cart.items' },
      ' outside ',
      { code: 'observer' },
      ', so nothing tracked it. It is wrapped in ',
      { code: 'observer' },
      ' now.',
    ],
  },
  feature: {
    storeEdit: {
      file: 'CartStore.ts',
      removed: [],
      added: ['applyCoupon(code: string) {', 'this.coupon = code;'],
    },
    verdict: [
      'Built and checked in the running app. ',
      { code: 'applyCoupon' },
      ' set ',
      { code: 'Cart.coupon' },
      ', and the computed ',
      { code: 'Cart.total' },
      ' went from 40 to 36.',
    ],
  },
};
