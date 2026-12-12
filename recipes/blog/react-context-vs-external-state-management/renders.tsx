// renders.tsx: the seven setups, each mounted fresh for each write, and how many times each part
// rendered for it. Counts, never timings. Run: npx tsx renders.tsx
import { rootElement } from './dom.ts';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  FOOTER,
  READERS,
  Scene,
  bodyRuns,
  renderCounts,
  resetCounts,
  sceneControls,
  variants,
  type Variant,
} from './variants.tsx';

interface Write {
  id: string;
  what: string;
  run(): Promise<void>;
}

const writes: Write[] = [
  {
    id: 'theme',
    what: 'one theme change',
    run: () => act(async () => sceneControls.current!.toggleTheme()),
  },
  {
    id: 'rename',
    what: 'one rename',
    run: () => act(async () => sceneControls.current!.rename('Grace')),
  },
  {
    id: 'cart',
    what: 'one item added to the cart',
    run: () => act(async () => sceneControls.current!.addToCart()),
  },
  {
    id: 'route',
    what: 'the provider renders for a reason the value does not carry (a route change)',
    run: () => act(async () => sceneControls.current!.navigate()),
  },
  {
    id: 'burst',
    what: '100 cart additions, each its own event',
    run: async () => {
      for (let addition = 0; addition < 100; addition += 1) {
        await act(async () => sceneControls.current!.addToCart());
      }
    },
  },
];

let disagreements = 0;

/** Mounts the page fresh, makes one write, and returns how many times each part rendered for it. */
async function measure(variant: Variant, write: Write) {
  const root = createRoot(rootElement);
  await act(async () => root.render(<Scene variant={variant} />));
  resetCounts();
  await write.run();
  const counted = { ...renderCounts };
  for (const reader of READERS) {
    if (counted[reader] !== (bodyRuns[reader] ?? 0)) disagreements += 1;
  }
  const screen = rootElement.textContent;
  await act(async () => root.unmount());
  return { counted, screen };
}

const results: Record<string, Record<string, Awaited<ReturnType<typeof measure>>>> = {};
for (const variant of variants) {
  results[variant.id] = {};
  for (const write of writes) results[variant.id][write.id] = await measure(variant, write);
}

const columns = [...READERS, FOOTER];
for (const write of writes) {
  console.log(`## ${write.id}: ${write.what}`);
  console.log(`setup | ${columns.join(' | ')}`);
  for (const variant of variants) {
    const { counted } = results[variant.id][write.id];
    const cells = columns.map((column) => String(counted[column] ?? 0));
    const memoChildren = READERS.map((reader) => counted[`${reader} (memo child)`] ?? 0).join(
      ' | ',
    );
    const extra = variant.memoChild ? `   (memo children: ${memoChildren})` : '';
    console.log(`${variant.id} ${variant.title} | ${cells.join(' | ')}${extra}`);
  }
}
console.log(
  `cross-check: ${disagreements} readers where the <Profiler> count and the reader's own count disagreed`,
);
for (const variant of variants)
  console.log(`screen after the burst, setup ${variant.id}: ${results[variant.id].burst.screen}`);
