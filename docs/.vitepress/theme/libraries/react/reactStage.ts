/// <reference types="vite/client" />
import { defineFrameStage } from '../../hub/stage/defineLiveStage';
import reactStageModule from './reactStage.frame.tsx?worker&url';

/**
 * The live stage of React's own hooks: a React app rendered in a frame of its own, whose state is
 * in the hooks of `rocket-state/adapters/react` (`reactStage.frame.tsx`).
 */
export const ReactLiveStage = defineFrameStage({
  library: 'react',
  storeKind: "a React app's hooks",
  label: 'Cart, Coupon',
  frameModule: reactStageModule,
});
