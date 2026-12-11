import type { SceneFixture } from '../fixtureRows';
import type { LibraryScene } from '../libraryScenes';
import fixture from '../fixtures/rocket.json';

/** Rocket State: the engine reports every write with its origin, and every reaction it woke. */
export const rocketScene: LibraryScene = {
  id: 'rocket',
  fixture: fixture as SceneFixture,
  usesReduxDevTools: true,
  triage: {
    diagnosis: [
      'The click reached the state: ',
      { code: 'Cart.items' },
      ' has one item, and it woke ',
      { code: 'SaveCart' },
      ' and ',
      { code: 'Total' },
      '. The state is right and the screen is not, so the fault is in the badge.',
    ],
    isDiagnosisFromEngine: true,
    badgeEdit: {
      file: 'CartBadge.tsx',
      removed: ['const count = cart$.items.peek().length;'],
      added: ['const count = usePodValue(() => cart$.items.get().length);'],
    },
    fix: [
      'Fixed. It read the count with ',
      { code: '.peek()' },
      ', which never subscribes. It reads with ',
      { code: 'usePodValue' },
      ' now.',
    ],
  },
  feature: {
    storeEdit: {
      file: 'CouponForm.tsx',
      removed: [],
      added: ["cart$.coupon.set(code, origin('CouponForm'))"],
    },
    verdict: [
      'Built and checked in the running app. ',
      { code: 'CouponForm' },
      ' wrote ',
      { code: 'Cart.coupon' },
      ', and ',
      { code: 'Total' },
      ' recomputed once: 40 to 36.',
    ],
    isVerdictFromEngine: true,
  },
};
