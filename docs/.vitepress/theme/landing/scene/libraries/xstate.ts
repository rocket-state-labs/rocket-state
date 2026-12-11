import type { SceneFixture } from '../fixtureRows';
import type { LibraryScene } from '../libraryScenes';
import fixture from '../fixtures/xstate.json';

/** XState: a cart machine whose context keeps the total, reported by `xstateInspector()`. */
export const xstateScene: LibraryScene = {
  id: 'xstate',
  fixture: fixture as SceneFixture,
  usesReduxDevTools: false,
  triage: {
    diagnosis: [
      'The click reached the state: ',
      { code: 'ADD_ITEM' },
      ' put one item in ',
      { code: 'Cart.context.items' },
      '. The state is right and the screen is not, so the fault is in the badge.',
    ],
    badgeEdit: {
      file: 'CartBadge.tsx',
      removed: ['const count = cartActor.getSnapshot().context.items.length;'],
      added: ['const count = useSelector(cartActor, itemCount);'],
    },
    fix: [
      'Fixed. It read ',
      { code: 'cartActor.getSnapshot()' },
      ', which never subscribes. It reads with ',
      { code: 'useSelector' },
      ' now.',
    ],
  },
  feature: {
    storeEdit: {
      file: 'cartMachine.ts',
      removed: [],
      added: [
        'APPLY_COUPON: {',
        "actions: [assign({ coupon: ({ event }) => event.code }), 'updateTotal'],",
      ],
    },
    verdict: [
      'Built and checked in the running app. ',
      { code: 'APPLY_COUPON' },
      ' set ',
      { code: 'Cart.context.coupon' },
      ', and ',
      { code: 'Cart.context.total' },
      ' went from 40 to 36.',
    ],
  },
};
