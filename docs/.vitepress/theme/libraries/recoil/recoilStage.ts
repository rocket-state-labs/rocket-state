import { defineFrameStage } from '../../hub/stage/defineLiveStage';
// (Its own bundle, on the React 18 copy the repository installs: `hub/stage/stageFrames.ts`)
import recoilStageModule from './recoilStage.frame.tsx?frame&react=18';

/**
 * The live stage of Recoil: a `<RecoilRoot>` with three atoms, two selectors and
 * `<ReportRecoilState selectors />`, in a frame of its own, on React 18
 * (`recoilStage.frame.tsx`). Each atom and selector is a label of its own, by its key: the
 * header names them all.
 */
export const RecoilLiveStage = defineFrameStage({
  library: 'recoil',
  storeKind: 'a RecoilRoot',
  labels: ['cart', 'coupon', 'session', 'cartTotal', 'shippingQuote'],
  frameModule: recoilStageModule,
});
