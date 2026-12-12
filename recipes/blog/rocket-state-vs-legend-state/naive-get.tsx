// naive-get.tsx: what a plain .get() in a component body does in each library, with nothing
// around it, and what Legend-State's observer() does. One value changes; do the components follow?
import { newRoot } from './dom.ts';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { pod } from 'rocket-state';
import { observable } from '@legendapp/state';
import { observer } from '@legendapp/state/react';
import { observable as observable3 } from '@legendapp/state-v3';
import { observer as observer3 } from '@legendapp/state-v3/react';
import { bump, log } from './probe.tsx';
import { versionOf } from './versions.ts';

interface Theme {
  get: () => string;
  set: (theme: string) => void;
}

async function show(library: string, theme: Theme, observed?: () => ReactNode) {
  function Plain() {
    bump('render:Plain');
    return <p>plain get(): {theme.get()}</p>;
  }
  const place = newRoot();
  const root = createRoot(place);
  await act(async () =>
    root.render(
      <>
        <Plain />
        {observed?.()}
      </>,
    ),
  );
  log.length = 0;
  await act(async () => theme.set('light'));
  console.log(`${library} | renders: ${log.join(', ') || 'none'} | screen: ${place.textContent}`);
  await act(async () => root.unmount());
}

const rocket$ = pod({ theme: 'dark' });
await show(`Rocket State ${versionOf('rocket-state')}`, rocket$.theme);

const legend$ = observable({ theme: 'dark' });
const Observed = observer(function Observed() {
  bump('render:Observed');
  return <p>observer + get(): {legend$.theme.get()}</p>;
});
await show(`Legend-State ${versionOf('@legendapp/state')}`, legend$.theme, () => <Observed />);

const legend3$ = observable3({ theme: 'dark' });
const Observed3 = observer3(function Observed() {
  bump('render:Observed');
  return <p>observer + get(): {legend3$.theme.get()}</p>;
});
await show(`Legend-State ${versionOf('@legendapp/state-v3')}`, legend3$.theme, () => <Observed3 />);
