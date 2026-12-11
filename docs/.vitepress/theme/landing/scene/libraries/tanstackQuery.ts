import type { SceneFixture } from '../fixtureRows';
import type { LibraryScene } from '../libraryScenes';
import fixture from '../fixtures/tanstack-query.json';

/** TanStack Query: the cart is server state, refetched after each mutation. */
export const tanstackQueryScene: LibraryScene = {
  id: 'tanstack-query',
  fixture: fixture as SceneFixture,
  usesReduxDevTools: false,
  // The cache reports every step of a request: the result shows the mutation and the
  // query's answers, and the paths of the cart's data first
  shows: {
    event: (event) => (event.action as { type?: string } | undefined)?.type === 'success',
    path: (path) => path.includes('.data.'),
  },
  triage: {
    diagnosis: [
      'The click reached the server and the cache: ',
      { code: 'addItem' },
      ' succeeded, and ',
      { code: '["cart"]' },
      ' came back with one item. The cache is right and the screen is not, so the fault is in the badge.',
    ],
    badgeEdit: {
      file: 'CartBadge.tsx',
      removed: ["const cart = queryClient.getQueryData<Cart>(['cart']);"],
      added: ['const { data: cart } = useQuery(cartQuery);'],
    },
    fix: [
      'Fixed. It read the cart with ',
      { code: 'getQueryData' },
      ', which never subscribes. It reads with ',
      { code: 'useQuery' },
      ' now.',
    ],
  },
  feature: {
    storeEdit: {
      file: 'CouponForm.tsx',
      removed: [],
      added: ["const applyCoupon = useMutation(cartMutation('applyCoupon', server.postCoupon));"],
    },
    verdict: [
      'Built and checked in the running app. ',
      { code: 'applyCoupon' },
      ' succeeded, ',
      { code: '["cart"]' },
      ' was refetched, and its ',
      { code: 'data.total' },
      ' went from 40 to 36.',
    ],
  },
};
