import type { SceneFixture } from '../fixtureRows';
import type { LibraryScene } from '../libraryScenes';
import fixture from '../fixtures/recoil.json';

/** Recoil: a cart atom and a total selector, reported by `<ReportRecoilState selectors />`. */
export const recoilScene: LibraryScene = {
  id: 'recoil',
  fixture: fixture as SceneFixture,
  usesReduxDevTools: false,
  triage: {
    diagnosis: [
      'The click reached the state: ',
      { code: 'cart.items[0]' },
      ' is new, and ',
      { code: 'cartTotal' },
      ' followed. The state is right and the screen is not, so the fault is in the badge.',
    ],
    badgeEdit: {
      file: 'CartBadge.tsx',
      removed: ['const count = useMemo(() => cart.items.length, []);'],
      added: ['const count = cart.items.length;'],
    },
    fix: [
      'Fixed. It kept the count in a ',
      { code: 'useMemo' },
      ' with no dependencies, so it never changed. It reads ',
      { code: 'cart.items.length' },
      ' on every render now.',
    ],
  },
  feature: {
    storeEdit: {
      file: 'CouponForm.tsx',
      removed: [],
      added: [
        'const applyCoupon = (code: string) => setCart((cart) => ({ ...cart, coupon: code }));',
      ],
    },
    verdict: [
      'Built and checked in the running app. ',
      { code: 'cart.coupon' },
      ' changed, and the selector ',
      { code: 'cartTotal' },
      ' went from 40 to 36.',
    ],
  },
};
