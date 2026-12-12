// persist.ts: the same setting saved to localStorage by each library, then read back by a second
// "page load". jsdom supplies localStorage.
import './dom.ts';
import { persist, pod } from 'rocket-state';
import { observable } from '@legendapp/state';
import { persistObservable } from '@legendapp/state/persist';
import { ObservablePersistLocalStorage } from '@legendapp/state/persist-plugins/local-storage';
import { observable as observable3 } from '@legendapp/state-v3';
import { ObservablePersistLocalStorage as LocalStorage3 } from '@legendapp/state-v3/persist-plugins/local-storage';
import { syncObservable } from '@legendapp/state-v3/sync';

const settle = () => new Promise((done) => setTimeout(done, 50));
const settings = () => ({ theme: 'dark', fontSize: 14 });

// #region setups
// Rocket State
const rocket = () => pod(settings(), { persist: persist('rocket-settings') });
// Legend-State 2
const legend = () => {
  const settings$ = observable(settings());
  persistObservable(settings$, {
    local: 'legend-settings',
    pluginLocal: ObservablePersistLocalStorage,
  });
  return settings$;
};
// Legend-State 3
const legend3 = () => {
  const settings$ = observable3(settings());
  syncObservable(settings$, { persist: { name: 'legend3-settings', plugin: LocalStorage3 } });
  return settings$;
};
// #endregion setups

rocket().theme.set('light');
legend().theme.set('light');
legend3().theme.set('light');
await settle();
for (const key of ['rocket-settings', 'legend-settings', 'legend3-settings']) {
  console.log(`saved | ${key} | ${localStorage.getItem(key)}`);
}
// A second page load: new state, read from what was saved
console.log(`reloaded | rocket-settings | ${rocket().theme.get()}`);
console.log(`reloaded | legend-settings | ${legend().theme.peek()}`);
console.log(`reloaded | legend3-settings | ${legend3().theme.peek()}`);
