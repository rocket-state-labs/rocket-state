import type { SceneFixture } from '../fixtureRows';
import type { LibraryScene } from '../libraryScenes';
import fixture from '../fixtures/jotai.json';

/** Jotai: a cart atom and a derived total atom, with the write atoms named as actions. */
export const jotaiScene: LibraryScene = {
  id: 'jotai',
  fixture: fixture as SceneFixture,
  usesReduxDevTools: false,
  triage: {
    diagnosis: [
      'The click reached the state: ',
      { code: 'addToCart' },
      ' put one item in ',
      { code: 'Cart.items' },
      ', and ',
      { code: 'Total' },
      ' followed. The state is right and the screen is not, so the fault is in the badge.',
    ],
    badgeEdit: {
      file: 'CartBadge.tsx',
      removed: ['const count = store.get(cartAtom).items.length;'],
      added: ['const count = useAtomValue(cartAtom).items.length;'],
    },
    fix: [
      'Fixed. It read the atom with ',
      { code: 'store.get(cartAtom)' },
      ', which never subscribes. It reads with ',
      { code: 'useAtomValue' },
      ' now.',
    ],
  },
  feature: {
    storeEdit: {
      file: 'atoms.ts',
      removed: [],
      added: [
        'const applyCouponAtom = atom(null, (get, set, code: string) =>',
        'set(cartAtom, { ...get(cartAtom), coupon: code }),',
      ],
    },
    verdict: [
      'Built and checked in the running app. ',
      { code: 'applyCoupon' },
      ' set ',
      { code: 'Cart.coupon' },
      ', and the derived atom ',
      { code: 'Total' },
      ' went from 40 to 36.',
    ],
  },
};
