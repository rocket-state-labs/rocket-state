import { observable, runInAction } from 'mobx';
import { reportMobxObservable } from '../src/adapters/mobx';
import { describeStoreMadeInState, strictModeStops } from './helpers/strictModeStores';

// (A MobX store is watched only for a session: one that is not watched as it loses its
// label hears of no change that would take it back, as `reportMobxObservable` says)
describeStoreMadeInState(
  'MobX',
  () => () => {
    const counter = observable({ count: 0 });
    strictModeStops.push(reportMobxObservable(counter, { identify: 'Counter' }));
    return {
      increase: () =>
        runInAction(() => {
          counter.count += 1;
        }),
    };
  },
  false,
);
