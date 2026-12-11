/**
 * The frame of Recoil's live stage: its app (`recoilStageApp.tsx`), run by `runFrameStage()`,
 * where it reports to a session of its own.
 *
 * Recoil does not run on React 19, so this frame runs on the React 18 copy the repository
 * installs: its page imports it with `?frame&react=18`, and `react` and `react-dom`, as this
 * module, Recoil and the adapter import them, are React 18 in its script.
 */
import { runFrameStage } from '../../hub/stage/runFrameStage';
import { createRecoilStageApp } from './recoilStageApp';

runFrameStage({
  sessionName: 'Orbit Supply',
  createApp: (showView, appElement) => createRecoilStageApp(showView, appElement ?? document.body),
});
