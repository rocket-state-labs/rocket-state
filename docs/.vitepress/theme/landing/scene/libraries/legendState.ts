import type { SceneFixture } from '../fixtureRows';
import type { LibraryScene } from '../libraryScenes';
import fixture from '../fixtures/legend-state.json';

/** Legend-State: a cart observable and a computed total, each reported. */
export const legendStateScene: LibraryScene = {
  id: 'legend-state',
  fixture: fixture as SceneFixture,
  usesReduxDevTools: false,
  triage: {
    diagnosis: [
      'The click reached the state: ',
      { code: 'Cart.items[0]' },
      ' is new, and ',
      { code: 'Total' },
      ' changed with it. The state is right and the screen is not, so the fault is in the badge.',
    ],
    badgeEdit: {
      file: 'CartBadge.tsx',
      removed: ['const count = cart$.items.peek().length;'],
      added: ['const count = useSelector(() => cart$.items.get().length);'],
    },
    fix: [
      'Fixed. It read the count with ',
      { code: '.peek()' },
      ', which never tracks. It reads with ',
      { code: 'useSelector' },
      ' now.',
    ],
  },
  feature: {
    storeEdit: { file: 'CouponForm.tsx', removed: [], added: ['cart$.coupon.set(code)'] },
    verdict: [
      'Built and checked in the running app. ',
      { code: 'Cart.coupon' },
      ' changed, and the computed ',
      { code: 'Total' },
      ' went from 40 to 36.',
    ],
  },
};
