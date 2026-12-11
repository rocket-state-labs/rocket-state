import { proxy } from 'valtio/vanilla';
import { reportValtioProxy } from '../src/adapters/valtio';
import { describeStoreMadeInState, strictModeStops } from './helpers/strictModeStores';

describeStoreMadeInState('Valtio', () => () => {
  const counter = proxy({ count: 0 });
  strictModeStops.push(reportValtioProxy(counter, { identify: 'Counter' }));
  return {
    increase: () => {
      counter.count += 1;
    },
  };
});
