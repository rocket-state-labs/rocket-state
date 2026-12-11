import { defineFrameStage } from '../../hub/stage/defineLiveStage';
// (Its own bundle, on the React 18 copy the repository installs: `hub/stage/stageFrames.ts`)
import recoilStageModule from './recoilStage.frame.tsx?frame&react=18';

/**
 * The live stage of Recoil: a `<RecoilRoot>` with one atom and `<ReportRecoilState />`, in a
 * frame of its own, on React 18 (`recoilStage.frame.tsx`).
 */
export const RecoilLiveStage = defineFrameStage({
  library: 'recoil',
  storeKind: 'a RecoilRoot',
  label: 'fuelCells',
  frameModule: recoilStageModule,
});
