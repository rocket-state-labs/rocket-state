---
title: Out of your production build
description: Put the session and the stores it reports behind a check the bundler settles at build time, and a production build carries nothing of the package - in Vite, Next.js, webpack, esbuild and React Native.
---

# Out of your production build

<p class="lede">The agent tooling is for development. Behind one check your bundler settles as it builds, a production build carries none of it: not the switch, not the adapters, not the sender. The project's own build check proves it on every change.</p>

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

A production build of that file carries nothing of the package. An app that calls `broadcast()` everywhere keeps that one function, which does nothing there. The project's build check bundles an app this way and fails if anything else is left.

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

## Good to know {#good-to-know}

- **The check has to be known at build time.** Behind a value read at run time (a feature flag, a query parameter) the code ships, because the bundler cannot tell that it never runs.
- **It follows the mode you build in.** A build run with `NODE_ENV=test` or `development` in its environment is not a production build to the bundler, and keeps the code.
- **Metro does not drop an unused import**, so in React Native the `require` goes inside the `__DEV__` block: [the table on Debug with Redux DevTools](/learn/practice/devtools#production).
- **With no session on, nothing is read.** An adapter left in a test build reports nothing and reads nothing of your store.

<p class="next">Next <a href="/agent/troubleshooting">When something does not show up</a></p>
