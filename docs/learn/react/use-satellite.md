---
title: Side effects in a component
description: Run code whenever the pods it reads change, for as long as a component is mounted, with no dependency array.
---

# Side effects in a component

<p class="lede">Run a side effect that follows your state while a component is on screen. It re-runs when a pod it read changes, and you never write a dependency array.</p>

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { useSatellite } from 'rocket-state/react';

const route$ = pod('/home');
const unread$ = pod(0);

export function PageTitle() {
  useSatellite(() => {
    document.title = `(${unread$.get()}) ${route$.get()}`;
  });
  return null;
}

route$.set('/settings'); // the title updates; PageTitle does not re-render
unread$.set(3); // and again: it read both pods, so it follows both
```

From mount to unmount:

<EffectLifeDiagram />

## `useSatellite()` {#usesatellite}

```ts
useSatellite(effect)
useSatellite(effect, { identify })
```

A **satellite** is a function that re-runs when the pods it read change. `useSatellite()` runs a [`satellite()`](/learn/state/react-to-changes#satellite) for as long as the component is mounted.

| | `useEffect` | `useSatellite` |
| :-- | :-- | :-- |
| When it re-runs | When a value in the dependency array changes between renders | When a pod it read with `.get()` changes |
| Dependency array | You write it | Tracked for you, on every run |
| Re-renders the component | The component must re-render first | Never needed: the effect runs without a render |

How it behaves:

- **Starts after mount.** The first run happens in an effect, after the component has mounted, never during render.
- **Re-runs when a pod it read changes.** Every pod read with `.get()` is a dependency. A pod it stops reading is dropped. A `.peek()` reads without subscribing.
- **Runs the latest closure.** Each run calls the effect from the most recent render React committed, so it sees the props on screen, also when a pod it reads changes in that very commit. See [Props in the effect](#props) for what starts a run.
- **Cleans up.** Return a function and it runs before each re-run and on unmount. On unmount the satellite also disconnects from every pod it read.
- **Batched.** Several writes inside one [launch](/learn/state/launch-pods#launchpods) (a batch: many updates, one reaction) run the effect once.
- **StrictMode-safe.** Under `<StrictMode>` React mounts, unmounts and mounts again. Each mount owns its own satellite, so exactly one stays live.

### With a cleanup

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { useSatellite } from 'rocket-state/react';

const room$ = pod('general');

declare function connectToRoom(room: string): { close(): void };

export function RoomConnection() {
  useSatellite(() => {
    const connection = connectToRoom(room$.get());
    return () => connection.close(); // runs before the next room, and on unmount
  });
  return null;
}
```

### Props in the effect {#props}

Pods start a run; props do not. An effect that uses a prop sees its current value on its next run, and a new prop alone starts none:

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { useSatellite, useSyncedPod } from 'rocket-state/react';

const route$ = pod('/home');

export function AppTitle({ appName }: { appName: string }) {
  // A prop as a pod: the effect reads it, so a new name is a reason to run
  const appName$ = useSyncedPod(appName);
  useSatellite(() => {
    document.title = `${route$.get()} | ${appName$.get()}`;
  });
  return null;
}
```

[`useSyncedPod()`](/learn/react/synced-pod#usesyncedpod) is the next page. Without it, `${appName}` in the effect is right at the next route change and stale until then.

With `{ identify: 'Title sync' }`, each run has a name your [coding agent](/learn/practice/mcp#mcp-option) and [Redux DevTools](/learn/practice/devtools#what-triggered-it) see, `useSatellite/Title sync`, with the pods that triggered it. The options are read once, when the satellite starts.

## Good to know

- Do not write a pod the effect reads with `.get()`. That re-triggers the effect, and after a hundred runs for one write Rocket State throws `Rocket State: a satellite keeps updating a pod it reads`. Read with `.peek()` when the value is only an input to the write. See [the loop guard](/learn/state/react-to-changes#loop-guard).
- It is a hook: never call it conditionally. To turn the effect on and off, read a pod inside it and return early.
- On a server no effect runs, so the satellite never starts there.
- For an effect that should live as long as the app, not one component, call `satellite()` at module level instead.

<p class="next">Next <a href="/learn/react/synced-pod">Bring props and other hooks into pods</a></p>
