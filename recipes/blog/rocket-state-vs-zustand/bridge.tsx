// bridge.tsx: moving one screen. The bridge in (a Zustand value read as a pod, current in the
// same render) and the bridge back (a pod's value written into the store), as the guide "Coming
// from Zustand" shows them. Prints the screen and how many times each component ran.
import { act, memo } from 'react';
import { createRoot } from 'react-dom/client';
import { create } from 'zustand';
import { pod, satellite, type ReadonlyPod } from 'rocket-state';
import { Satellite, useSyncedPod } from 'rocket-state/react';
import { newRoot } from './dom.ts';

const useAppStore = create<{ user: { name: string }; theme: string }>()(() => ({
  user: { name: 'Ada' },
  theme: 'dark',
}));
const renders = { Greeting: 0, Banner: 0 };

// #region bridge
function Greeting() {
  renders.Greeting += 1;
  const name = useAppStore((state) => state.user.name); // still Zustand
  const name$ = useSyncedPod(name); // a read-only pod, current in this render
  return <Banner name$={name$} />;
}
const Banner = memo(function Banner({ name$ }: { name$: ReadonlyPod<string> }) {
  renders.Banner += 1;
  return (
    <h1>
      Hello, <Satellite>{name$}</Satellite>
    </h1>
  );
});
// #endregion bridge

// The bridge back: a value that has moved to a pod, copied into the store that still reads it
const theme$ = pod('dark');
satellite(() => {
  useAppStore.setState({ theme: theme$.get() });
});

const place = newRoot();
const root = createRoot(place);
await act(async () => root.render(<Greeting />));
console.log(`first render | screen: ${place.textContent} | ${JSON.stringify(renders)}`);
await act(async () => useAppStore.setState({ user: { name: 'Grace' } }));
console.log(`store: rename to Grace | screen: ${place.textContent} | ${JSON.stringify(renders)}`);
await act(async () => theme$.set('light'));
console.log(
  `pod: theme to light | store.theme: ${useAppStore.getState().theme} | ${JSON.stringify(renders)}`,
);
await act(async () => root.unmount());
