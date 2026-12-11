import type { SceneFixture } from '../fixtureRows';
import type { LibraryScene } from '../libraryScenes';
import fixture from '../fixtures/react.json';

/** React's own hooks: the cart in `useReducer`, the total in `useMemo`, both the adapter's. */
export const reactScene: LibraryScene = {
  id: 'react',
  fixture: fixture as SceneFixture,
  usesReduxDevTools: false,
  triage: {
    diagnosis: [
      'The click reached the state: ',
      { code: 'AddButton' },
      ' dispatched ',
      { code: 'addItem' },
      ', and ',
      { code: 'Cart.items' },
      ' has one item. The state is right and the screen is not, so the fault is in the badge.',
    ],
    badgeEdit: {
      file: 'CartBadge.tsx',
      removed: ['const [count] = useState(cart.items.length);'],
      added: ['const count = cart.items.length;'],
    },
    fix: [
      'Fixed. It copied the count into ',
      { code: 'useState' },
      ', which keeps the first value. It reads ',
      { code: 'cart.items.length' },
      ' from context now.',
    ],
  },
  feature: {
    storeEdit: {
      file: 'cartReducer.ts',
      removed: [],
      added: ["case 'applyCoupon':", 'return { ...cart, coupon: action.code };'],
    },
    verdict: [
      'Built and checked in the running app. ',
      { code: 'CouponForm' },
      ' dispatched ',
      { code: 'applyCoupon' },
      ', and ',
      { code: 'Total' },
      ' went from 40 to 36.',
    ],
  },
};
