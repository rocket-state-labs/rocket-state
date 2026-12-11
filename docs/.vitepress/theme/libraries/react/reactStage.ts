import { defineFrameStage } from '../../hub/stage/defineLiveStage';
// (Its own bundle, with React's development build: `hub/stage/stageFrames.ts`)
import reactStageModule from './reactStage.frame.tsx?frame';

/**
 * The live stage of React's own hooks: a React shop rendered in a frame of its own, whose state is
 * in the hooks of `rocket-state/adapters/react` (`reactStage.frame.tsx`), under five labels.
 */
export const ReactLiveStage = defineFrameStage({
  library: 'react',
  storeKind: "a React app's hooks",
  labels: ['Cart', 'Coupon', 'Total', 'Sign-in', 'Banner'],
  frameModule: reactStageModule,
});
