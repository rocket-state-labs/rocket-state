---
title: Out of your production build
description: Put the session and the stores it reports behind a check the bundler settles at build time, and a production build carries nothing that sends - no session, no sender, no adapter but React's drop-in hooks - in Vite, Next.js, webpack, esbuild and React Native.
---

# Out of your production build

<p class="lede">The agent tooling is for development. Behind one check your bundler settles as it builds, a production build carries nothing that sends: not the switch, not the sender, and not the adapter of any library but React's hooks, which are your components' own state. The project's own build check proves it on every change.</p>

<AgentFlow flow="production" />

## One check {#production}

Put the switch and the stores you connect behind a check your bundler settles at build time:

```ts
import { create } from 'zustand';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportZustandStore } from 'rocket-state/adapters/zustand';

export const useUi = create(() => ({ cartOpen: false }));

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
  reportZustandStore(useUi, { identify: 'Ui' });
}
```

A production build of that file carries nothing of the package. An app that calls `broadcast()` everywhere keeps that one function, which does nothing there. The project's build check bundles an app of every adapter this way, written as its pages show it, and fails if anything else is left.

| Your build | Write the check as |
| :-- | :-- |
| Next.js, webpack, esbuild, Parcel | `process.env.NODE_ENV !== 'production'` |
| Vite | `import.meta.env.DEV` |
| React Native (Metro) | `if (__DEV__) { ... }`, with a `require` inside it |

## Where a store is connected inside its setup {#in-setup}

A middleware, a component or a hook's last argument carries the check itself:

```ts
import { configureStore } from '@reduxjs/toolkit';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { cartReducer } from './cart';

export const store = configureStore({
  reducer: { cart: cartReducer },
  middleware: (getDefaultMiddleware) =>
    process.env.NODE_ENV !== 'production'
      ? getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' }))
      : getDefaultMiddleware(),
});
```

- **Recoil:** `{process.env.NODE_ENV !== 'production' && <ReportRecoilState />}` inside the `<RecoilRoot>`.
- **React hooks:** pass the label behind the check, `useState('', process.env.NODE_ENV !== 'production' ? { identify: 'Coupon' } : undefined)`. Without it each hook is React's own.
- **Pods:** `rocketStateReduxDevTools.enable({ mcp: {} })` behind the same check. The `identify` labels stay: a few bytes each, and nothing reads them.

### React's hooks stay {#react-hooks}

Every other library's adapter leaves nothing in a production build. React's hooks are the exception, because they are not a report added beside your state: they are the hooks your components call, so the build keeps them. What stays is the hooks and the code they report through, at most <HubSize entry="rocket-state/adapters/react" /> gzipped (the limit of the whole entry), and none of the session or its sender. With no label, each hook hands back React's own at once; with no session ever on, a labelled one sends nothing. What each hook does there: [In a production build](/libraries/react/setup#production).

## Good to know {#good-to-know}

- **The check has to be known at build time.** Behind a value read at run time (a feature flag, a query parameter) the code ships, because the bundler cannot tell that it never runs.
- **It follows the mode you build in.** A build run with `NODE_ENV=test` or `development` in its environment is not a production build to the bundler, and keeps the code.
- **Metro does not drop an unused import**, so in React Native the `require` goes inside the `__DEV__` block: [the table on Debug with Redux DevTools](/learn/practice/devtools#production).
- **With no session on, nothing is sent and nothing is written down.** An adapter left in a test build reports nothing. Most return at once; the Redux reporter still compares the state's top-level values around each action, the Recoil component still keeps the latest value of each atom a transaction changed, and the Jotai adapter still mounts the atoms it was given. Each library's cost page says what its adapter does then.

<p class="next">Next <a href="/agent/troubleshooting">When something does not show up</a></p>
