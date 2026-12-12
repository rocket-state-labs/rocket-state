// render-counts.tsx: the same todo app three times, Rocket State, Legend-State 2 and Legend-State 3,
// the same eleven writes in the same order, and after each one which components rendered and
// which parts committed. Counts only, never timings.
import { newRoot } from './dom.ts';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { batch, computed, observable } from '@legendapp/state';
import { For, Memo, useSelector } from '@legendapp/state/react';
// Legend-State 3 is installed beside version 2 under the name @legendapp/state-v3; in an app of
// your own it is @legendapp/state at version 3
import { batch as batch3, observable as observable3 } from '@legendapp/state-v3';
import { For as For3, Memo as Memo3, useValue } from '@legendapp/state-v3/react';
import { makeScenario } from './legend-app.tsx';
import { log, type Scenario } from './probe.tsx';
import { scenario as rocket } from './rocket-app.tsx';
import { versionOf } from './versions.ts';

/** The log of one write, in three parts: the rows whose body ran, the title leaves, the rest. */
function tally(entries: string[]): string {
  const rows = new Set<number>();
  const titles = new Set<number>();
  const others = new Set<string>();
  for (const entry of entries) {
    if (entry.startsWith('render:Row#')) rows.add(Number(entry.slice('render:Row#'.length)));
    else if (entry.startsWith('commit:title#'))
      titles.add(Number(entry.slice('commit:title#'.length)));
    else others.add(entry);
  }
  const list = (ids: Set<number>) => [...ids].sort((a, b) => a - b).join(' ') || '-';
  return `rows: ${list(rows)} | titles: ${list(titles)} | other: ${[...others].sort().join(', ') || '-'}`;
}

const STEPS: Array<[string, (scenario: Scenario) => void]> = [
  ['rename the user', (app) => app.rename('Grace')],
  ['switch the theme', (app) => app.toggleTheme()],
  ['edit the title of todo 3', (app) => app.editTitle(3, 'Task three')],
  ['tick todo 3 done', (app) => app.toggleDone(3)],
  ['select todo 5', (app) => app.select(5)],
  ['select todo 7', (app) => app.select(7)],
  ['push todo 21', (app) => app.push({ id: 21, title: 'Task 21', done: false })],
  ['remove todo 10 from the middle', (app) => app.remove(10)],
  ['three writes in one batch', (app) => app.threeWritesInOneBatch()],
  ['swap todos 1 and 18', (app) => app.swap(1, 18)],
  ['rename to the name it already has', (app) => app.rename('Katherine')],
];

const LIBRARIES: Array<[string, Scenario]> = [
  [`Rocket State ${versionOf('rocket-state')}`, rocket],
  [
    `Legend-State ${versionOf('@legendapp/state')}`,
    makeScenario({ observable, computed, batch, For, Memo, useRead: useSelector }),
  ],
  [
    `Legend-State ${versionOf('@legendapp/state-v3')}`,
    // In version 3, a function given to observable() is a computed
    makeScenario({
      observable: observable3,
      computed: (compute) => observable3(compute),
      batch: batch3,
      For: For3,
      Memo: Memo3,
      useRead: useValue,
    }),
  ],
];

for (const [library, scenario] of LIBRARIES) {
  const root = createRoot(newRoot());
  await act(async () => root.render(<scenario.App />));
  for (const [index, [title, write]] of STEPS.entries()) {
    log.length = 0;
    await act(async () => write(scenario));
    console.log(`${library} | ${index + 1} ${title} | ${tally(log)}`);
  }
  await act(async () => root.unmount());
}
