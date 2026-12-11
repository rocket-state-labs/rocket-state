import type { SceneFixture } from '../fixtureRows';
import type { LibraryScene } from '../libraryScenes';
import fixture from '../fixtures/valtio.json';

/** Valtio: one proxy with a `total` getter, sent to Redux DevTools with `devtools()` too. */
export const valtioScene: LibraryScene = {
  id: 'valtio',
  fixture: fixture as SceneFixture,
  usesReduxDevTools: true,
  triage: {
    diagnosis: [
      'The click reached the state: ',
      { code: 'Cart.items[0]' },
      ' is new, and ',
      { code: 'Cart.total' },
      ' changed with it. The state is right and the screen is not, so the fault is in the badge.',
    ],
    badgeEdit: {
      file: 'CartBadge.tsx',
      removed: ['const count = cart.items.length;'],
      added: ['const count = useSnapshot(cart).items.length;'],
    },
    fix: [
      'Fixed. It read the proxy itself, which never subscribes. It reads ',
      { code: 'useSnapshot(cart)' },
      ' now.',
    ],
  },
  feature: {
    storeEdit: {
      file: 'cart.ts',
      removed: [],
      added: ['const applyCoupon = (code: string) => (cart.coupon = code);'],
    },
    verdict: [
      'Built and checked in the running app. ',
      { code: 'Cart.coupon' },
      ' is ',
      { code: '"ORBIT10"' },
      ', and the getter ',
      { code: 'Cart.total' },
      ' went from 40 to 36.',
    ],
  },
};
