import type { DefaultTheme } from 'vitepress';
import { reduxHub } from './redux';
import { zustandHub } from './zustand';
import { mobxHub } from './mobx';
import { valtioHub } from './valtio';
import { jotaiHub } from './jotai';
import { recoilHub } from './recoil';
import { legendStateHub } from './legend-state';
import { xstateHub } from './xstate';
import { tanstackQueryHub } from './tanstack-query';
import { reactHub } from './react';

/**
 * One sidebar per library an adapter serves, by the address its pages live under. Each is a
 * file of its own in this folder, so that a library's pages and its sidebar change together
 * and no two libraries' changes meet in one file.
 */
export const librarySidebars: DefaultTheme.SidebarMulti = {
  '/libraries/redux/': reduxHub,
  '/libraries/zustand/': zustandHub,
  '/libraries/mobx/': mobxHub,
  '/libraries/valtio/': valtioHub,
  '/libraries/jotai/': jotaiHub,
  '/libraries/recoil/': recoilHub,
  '/libraries/legend-state/': legendStateHub,
  '/libraries/xstate/': xstateHub,
  '/libraries/tanstack-query/': tanstackQueryHub,
  '/libraries/react/': reactHub,
};
