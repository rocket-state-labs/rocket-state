import type { App } from 'vue';
import { ReduxAgentReplay } from '../libraries/redux/reduxReplay';
import ReactCommitCycle from '../libraries/react/ReactCommitCycle.vue';
import ReactHero from '../libraries/react/ReactHero.vue';
import { ReactAgentReplay } from '../libraries/react/reactReplay';
import { ReactLiveStage } from '../libraries/react/reactStage';
// Recoil
import RecoilGraphDiagram from '../libraries/recoil/RecoilGraphDiagram.vue';
import { RecoilAgentReplay } from '../libraries/recoil/recoilReplay';
import { RecoilLiveStage } from '../libraries/recoil/recoilStage';
import { ReduxLiveStage } from '../libraries/redux/reduxStage';
// Zustand
import { ZustandAgentReplay } from '../libraries/zustand/zustandReplay';
import { ZustandLiveStage } from '../libraries/zustand/zustandStage';
// MobX
import { MobxAgentReplay } from '../libraries/mobx/mobxReplay';
import { MobxLiveStage } from '../libraries/mobx/mobxStage';
// Valtio
import { ValtioAgentReplay } from '../libraries/valtio/valtioReplay';
import { ValtioLiveStage } from '../libraries/valtio/valtioStage';
// Legend-State
import { LegendStateAgentReplay } from '../libraries/legend-state/legendStateReplay';
import { LegendStateLiveStage } from '../libraries/legend-state/legendStateStage';
// TanStack Query
import TanStackQueryLife from '../libraries/tanstack-query/TanStackQueryLife.vue';
import { TanStackQueryAgentReplay } from '../libraries/tanstack-query/tanstackQueryReplay';
import { TanStackQueryLiveStage } from '../libraries/tanstack-query/tanstackQueryStage';
// Jotai
import { JotaiAgentReplay } from '../libraries/jotai/jotaiReplay';
import { JotaiLiveStage } from '../libraries/jotai/jotaiStage';
// XState and XState Store
import XStateHandles from '../libraries/xstate/XStateHandles.vue';
import { XStateAgentReplay } from '../libraries/xstate/xstateReplay';
import XStateStage from '../libraries/xstate/XStateStage.vue';
import HubCompare from './HubCompare.vue';
import HubDoor from './HubDoor.vue';
import HubHero from './HubHero.vue';
import HubResult from './HubResult.vue';
import HubRow from './HubRow.vue';
import HubRows from './HubRows.vue';
import HubSession from './HubSession.vue';
import HubSize from './HubSize.vue';
import HubStep from './HubStep.vue';

/**
 * Registers the components every library's pages share (the parts a hub page is built from)
 * and each library's own visuals, so that a page writes `<HubHero library="redux" />` without
 * importing anything. Called once, as the theme starts.
 *
 * A library's own visuals are made in its folder (`libraries/<id>/`) with `defineLiveStage()`
 * and `defineAgentReplay()`, and registered below under the library's name.
 */
export function registerHubComponents(app: App): void {
  app.component('HubHero', HubHero);
  app.component('HubResult', HubResult);
  app.component('HubRows', HubRows);
  app.component('HubRow', HubRow);
  app.component('HubCompare', HubCompare);
  app.component('HubSession', HubSession);
  app.component('HubStep', HubStep);
  app.component('HubDoor', HubDoor);
  app.component('HubSize', HubSize);

  // Redux and Redux Toolkit
  app.component('ReduxAgentReplay', ReduxAgentReplay);
  app.component('ReduxLiveStage', ReduxLiveStage);

  // React's own hooks (a stage run in a frame: React needs a page)
  app.component('ReactLiveStage', ReactLiveStage);
  app.component('ReactAgentReplay', ReactAgentReplay);
  app.component('ReactCommitCycle', ReactCommitCycle);
  app.component('ReactHero', ReactHero);

  // Recoil (a stage run in a frame, on React 18: Recoil does not run on React 19)
  app.component('RecoilLiveStage', RecoilLiveStage);
  app.component('RecoilAgentReplay', RecoilAgentReplay);
  app.component('RecoilGraphDiagram', RecoilGraphDiagram);

  // Zustand
  app.component('ZustandAgentReplay', ZustandAgentReplay);
  app.component('ZustandLiveStage', ZustandLiveStage);

  // MobX
  app.component('MobxAgentReplay', MobxAgentReplay);
  app.component('MobxLiveStage', MobxLiveStage);

  // Valtio
  app.component('ValtioAgentReplay', ValtioAgentReplay);
  app.component('ValtioLiveStage', ValtioLiveStage);

  // Legend-State
  app.component('LegendStateAgentReplay', LegendStateAgentReplay);
  app.component('LegendStateLiveStage', LegendStateLiveStage);

  // TanStack Query
  app.component('TanStackQueryAgentReplay', TanStackQueryAgentReplay);
  app.component('TanStackQueryLiveStage', TanStackQueryLiveStage);
  app.component('TanStackQueryLife', TanStackQueryLife);

  // Jotai
  app.component('JotaiAgentReplay', JotaiAgentReplay);
  app.component('JotaiLiveStage', JotaiLiveStage);

  // XState and XState Store
  app.component('XStateAgentReplay', XStateAgentReplay);
  app.component('XStateHandles', XStateHandles);
  app.component('XStateLiveStage', XStateStage);
}
