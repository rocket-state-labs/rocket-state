---
title: Server rendering and Next.js
description: Use pods with server rendering in Next.js, Remix or any React server setup, and move server data into pods safely.
---

# Server rendering and Next.js

<p class="lede">Rocket State works with server rendering in Next.js (App Router and Pages Router), Remix and any setup that renders React on a server. This page covers what to import where, how server data reaches your pods, and the two mistakes a server makes possible.</p>

**Checked against a real app, on every change to the library.** A Next.js 16 App Router app is built against the packed package, with and without the [React Compiler](/why/react-compatibility#react-compiler). The check reads the server's HTML, loads the page in Chrome and expects hydration with no warning, for every row of the two tables below, the per-request pattern and `.hydrate()` in an effect.

```tsx
// app/cart/CartBadge.tsx
'use client';

import React from 'react';
import { Satellite } from 'rocket-state/react';
import { cart$ } from '../state/cart';

// cart$ is filled in the browser, after hydration. On the server it holds its initial value
// (see "Module-level pods are shared on the server" below).
export function CartBadge() {
  return (
    <span className="badge">
      <Satellite>{cart$.count}</Satellite>
    </span>
  );
}
```

The two mistakes, both about a pod created at module level:

| Mistake | What goes wrong | The way that works |
| :-- | :-- | :-- |
| Writing a request's data into it while rendering on the server | The server has one copy for every request, so one user's data can reach another user's HTML | [A pod per request](#per-request): `usePod()` plus context |
| Showing, in the first browser render, a value the server did not have | React reports a hydration mismatch | [Write it after hydration](#mismatch), or render it after mount |

## What to import where

| Entry point | Server Components | Client Components | Server (Node) code |
| :-- | :-- | :-- | :-- |
| `rocket-state` | Yes | Yes | Yes |
| `rocket-state/reducer`, `rocket-state/async` | Yes | Yes | Yes |
| `rocket-state/devtools` | Safe to import; call `enable()` on the client | Yes | Safe to import |
| `rocket-state/react` | **No** | Yes | No |

- The core and the non-React entry points never import React and touch no browser global (`window`, `document`, `localStorage`) when they are imported. You can import them anywhere.
- `rocket-state/react` is **client-only**. Its hooks and components use React hooks, and Server Components cannot run hooks. Import it only from files that start with `'use client'`. The package does not add that directive for you. Used in a Server Component, the page builds but the request fails with a `TypeError` saying that `useRef` is not a function.

## What runs on a server

| | On a server |
| :-- | :-- |
| `usePodValue()`, `<Satellite>`, `<Satellite.Each>` | Render whatever the pod holds at that moment |
| `usePod()`, `useReducerPod()` | Create a fresh pod for this render |
| `useSyncedPod()` | Holds the value it was given; no effect runs and no `useLayoutEffect` warning is printed (a test that renders to a string inside jsdom on React 18 does print it: there is a `window` there, so the hook takes it for a browser) |
| `useSatellite()` | Never starts: effects do not run on a server |
| `useAsyncPod()` | Fetches nothing. With `initialArgs` it renders as loading |
| `asyncPod()` at module level with `initialArgs` | Starts its fetch when the module is first evaluated, on the server as well |

## Module-level pods are shared on the server {#shared}

A pod created at module level exists once **per JavaScript process**. In the browser that means once per tab. On a server it means **once for every request that process handles**. Never write request- or user-specific data into a module-level pod during server rendering.

<SharedPodDiagram />

### Per-request state: `usePod()` plus context {#per-request}

For data that comes from the request (the signed-in user, a fetched record), create the pod inside a client component with [`usePod()`](/learn/react/local-state#usepod) and share it through context. Each server render creates its own pod, and on the client the pod lives as long as the provider.

```tsx
// app/state/ProfileProvider.tsx
'use client';

import React, { createContext, useContext, type ReactNode } from 'react';
import type { Pod } from 'rocket-state';
import { usePod } from 'rocket-state/react';

export interface Profile {
  name: string;
  plan: 'free' | 'pro';
}

const ProfileContext = createContext<Pod<Profile> | null>(null);

export function ProfileProvider({ initialProfile, children }: { initialProfile: Profile; children: ReactNode }) {
  const profile$ = usePod(initialProfile); // first render only; later props are ignored
  return <ProfileContext.Provider value={profile$}>{children}</ProfileContext.Provider>;
}

export function useProfilePod(): Pod<Profile> {
  const profile$ = useContext(ProfileContext);
  if (profile$ === null) {
    throw new Error('useProfilePod() must be used inside <ProfileProvider>');
  }
  return profile$;
}
```

```tsx
// app/account/page.tsx (a Server Component)
import React from 'react';
import { loadProfileForRequest } from '../lib/profile';
import { ProfileProvider } from '../state/ProfileProvider';
import { AccountForm } from './AccountForm';

export default async function AccountPage() {
  const profile = await loadProfileForRequest();
  return (
    <ProfileProvider initialProfile={profile}>
      <AccountForm />
    </ProfileProvider>
  );
}
```

The server render and the first client render start from the same `initialProfile`, so the HTML matches.

## `.hydrate()` {#hydrate}

```ts
pod$.hydrate(value)
```

`.hydrate(value)` loads an outside payload (a server response, a stored value) into a pod as one change. It bypasses the pod's `shouldUpdate` comparator, and does nothing when given the value the pod already holds, so running it again with the same object is cheap.

Use it to move server data into a **global** pod on the client:

```tsx
// app/state/CatalogHydrator.tsx
'use client';

import React, { useEffect, type ReactNode } from 'react';
import { catalog$, type Catalog } from './catalog';

export function CatalogHydrator({ catalog, children }: { catalog: Catalog; children: ReactNode }) {
  useEffect(() => {
    catalog$.hydrate(catalog);
  }, [catalog]);
  return <>{children}</>;
}
```

Hydrating in an effect runs only in the browser, so the shared server pod is never written. The trade-off is one extra render after mount, and the server HTML shows the pod's initial value. When the HTML must already contain the data, pass it as props, or use the `usePod()` pattern above, instead of reading it from a global pod.

## Persisted pods and hydration mismatches {#mismatch}

The first render in the browser must show what the server rendered. So a pod that a server-rendered component reads must hold, at that moment, the value it held on the server: any write to it before `hydrateRoot()` has run (in a module, in a script that runs first) makes React report a hydration mismatch and render that part again. Write such a pod in an effect, as above, or after hydration.

Persistence is the usual way to get there without writing anything. With [`persist`](/learn/state/persist#persist) and `localStorage`, the stored value is loaded **when the pod is created**. A server has no `localStorage`, so it renders the initial value, while the browser's first render already sees the stored value. React reports that as a hydration mismatch.

Render persisted values only after mount:

```tsx
'use client';

import React, { useEffect, useState } from 'react';
import { Satellite } from 'rocket-state/react';
import { settings$ } from '../state/settings';

export function ThemeName() {
  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => setHasMounted(true), []);
  return hasMounted ? <Satellite>{settings$.theme}</Satellite> : null;
}
```

### A part of the page that is hydrated later {#late-hydration}

React hydrates a streamed page in pieces: a `<Suspense>` boundary may be hydrated seconds after the shell, and the shell is live meanwhile. If a click there writes a pod that the waiting piece also shows, that piece's HTML still shows the old value.

Rocket State hands React the value the HTML shows for that render, and the current one right after it. React keeps the piece's DOM, and what the user typed into it, and then updates the text:

| The piece shows the pod with | While it is hydrated |
| :-- | :-- |
| `usePodValue()`, with a pod, a computed pod or any selector | Renders what its HTML shows, then the current value |
| `<Satellite>`, with a pod or a render function | The same |
| `<Satellite.Each>` | Renders the current rows. If they differ from the HTML, React renders that piece again from scratch |

"What the HTML shows" is the state as it was when hydration started: the selector or render function is run against the values every pod held then. It makes no difference which pod it reads or how:

- a pod that nothing on the page has read before;
- a pod read with `.peek()`;
- the pod of a list row that has moved up since, or was removed: it reads the row it had;
- the pod of a row that a `<Satellite.Each>` over a computed list handed on: it reads that row as the computed list had it then;
- a selector that throws for the values of now. The HTML is hydrated first, and the error reaches your error boundary in the render that follows, with the DOM around it kept;
- a field that held an object then and holds a string, a number, a list or `null` now. Its fields are the fields of then, also one named `push` or `remove`.

A write made before hydration starts (a persisted pod, loaded as it was created) is still a mismatch, as above.

To answer this way, Rocket State keeps what each pod held when hydration started, from the first write to that pod on, for as long as a hydrated component is on screen. When the last one has left, the browser may reclaim those values whenever it wants the memory, and a piece hydrated before it does still gets them.

### Say where hydration starts {#starthydration}

Call `startHydration()` right before `hydrateRoot()`. It marks the moment: what the pods hold now is what the HTML was made from.

```tsx
import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { startHydration } from 'rocket-state/react';
import { App } from './App';

startHydration(); // the HTML about to be hydrated shows what the pods hold now
hydrateRoot(document.getElementById('root') as HTMLElement, <App />);
```

Without the call, hydration is taken to start the first time React hydrates a component that reads a pod, a `<Satellite.Each>` among them. On most pages that is the shell, in the same moment. The call is what covers the rest:

- **A page whose shell reads no pod.** A click there can write a pod before any component that reads one is hydrated, and nothing has marked the start yet.
- **A second root whose HTML is newer than the page.** An app may fetch HTML for another root long after the page loaded, or an island's code may arrive later and fill the pods it makes with its server data. That HTML shows what the pods hold at that time: call `startHydration()` right before that root's `hydrateRoot()`.

```tsx
import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { startHydration } from 'rocket-state/react';
import { SidePanel } from './SidePanel';

export async function openSidePanel(container: HTMLElement): Promise<void> {
  const response = await fetch('/side-panel');
  container.innerHTML = await response.text();
  startHydration(); // this HTML is newer than the page
  hydrateRoot(container, <SidePanel />);
}
```

| The second root's HTML | `startHydration()` before its `hydrateRoot()` |
| :-- | :-- |
| Came with the page (an island hydrated when it comes into view) | No: its HTML shows the page's state, and a write the first root made since is what its first render must not show |
| Fetched later, or shows pods made or filled after the page started to hydrate | Yes |
| Made in its first render with `usePod()` from props | Either: such a pod holds what the server rendered |

React gives a library no way to tell these roots apart: the same pods, written in the same order, are hydrated against HTML that differs only in what the server knew when it made it. Without a call, a root is hydrated from what the pods held when the page started to hydrate, for as long as that is [kept](/reference/caveats#hydration-state). Each call starts over for every part still waiting to be hydrated, in every root: a piece of an earlier root that waits then renders what the pods held at the latest call, and React renders it anew if one of those was written in between. If your framework calls `hydrateRoot()` for you, make an island's own pods in its first render with `usePod()` instead of filling module-level pods before it hydrates.

`renderToString()` in a browser (a map popup, an email preview) is not hydration, and always renders what the pods hold now.

## Let your agent see both sides {#agent}

A server-rendered app has state in two places, and a coding agent can read each: the browser's pods on one MCP server, the server process's on another. Turn each on where only that side runs.

```tsx
// app/components/DevTools.tsx: the browser's side
'use client';

import { rocketStateReduxDevTools } from 'rocket-state/devtools';

// A client file is also run on the server, to render its HTML: ask for a window
if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
  rocketStateReduxDevTools.enable({ name: 'Browser', mcp: {} });
}

export function DevTools() {
  return null;
}
```

```ts
// instrumentation.ts: the server's side. Next.js runs register() once, when the process starts
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NODE_ENV !== 'production') {
    const { rocketStateReduxDevTools } = await import('rocket-state/devtools');
    rocketStateReduxDevTools.enable({ name: 'Server', mcp: { port: 7718 } });
  }
}
```

One MCP server shows one app, so the two sides report to two ports: `npx rocket-state mcp` for the browser and `npx rocket-state mcp --port 7718` for the server. Without the `window` check the browser's file would report the server's pods as well, into the browser's session. See [Let a coding agent see your state](/learn/practice/mcp#server) and [Debug with Redux DevTools](/learn/practice/devtools#rocketstatereduxdevtools); on a server `enable()` without `mcp` finds no extension and does nothing.

## Good to know

- `restorePods()` on a server resets the shared pods for every request. Keep it for tests and client-side flows such as log out.
- `renderToString()` called **in the browser** renders what the pods hold now, also on a page that is still being hydrated. It needs no call: [`startHydration()`](#starthydration) is for `hydrateRoot()` only, and calling it while a part of the page still waits to be hydrated starts that part over from the values of now.
- Pods themselves never touch `window` at import, so importing a state module from a Server Component is safe. Only `rocket-state/react` needs `'use client'`.

**A whole app to copy from:** [the Next.js recipe](/recipes/apps#nextjs) has every pattern on this page, and an MCP server for each side.

<p class="next">Next <a href="/learn/react/react-native">React Native and Expo</a></p>
