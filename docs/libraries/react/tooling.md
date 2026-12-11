---
title: React DevTools, the React Compiler and React Native with reported hooks
description: How labelled hooks show in React DevTools, what the React Compiler and the react-hooks lint rules make of them, and how a React Native app reports to the MCP server from a simulator or a phone.
---

# DevTools, the Compiler and React Native

<p class="lede">The hooks are React's, so the tools you have keep working: React DevTools shows each label, the React Compiler compiles the components that call them, and a React Native app reports from the simulator as a web app does from the browser.</p>

## React DevTools {#devtools}

A labelled hook shows its label in React DevTools, beside the hook, through `useDebugValue`: the component's panel reads `Cart`, `Coupon` and `Total` where it would read three unnamed hooks. A hook without a label shows as React's does. Outside React DevTools, `useDebugValue` does nothing.

React DevTools shows what a component holds now, to you. The session shows the agent what each commit changed, in order, with the action and the component that made it, and keeps it.

## The React Compiler {#compiler}

Components that call the hooks compile as any component does, and report the same: the adapter's React tests run a second time with every test component compiled by the React Compiler (`pnpm test:compiler`), and must report the same. Where the Compiler memoizes a value made in render, `useReport` of it is reported only when it changes.

- **The Compiler knows React's own hooks by where they come from.** Some of its checks are of `useState` itself, such as a state set during render, which may loop: it reports that for React's `useState`, and not for the adapter's, which it compiles as a custom hook. Where you want every check of the Compiler on a component, keep React's `useState` there and report its value with [`useReport()`](/libraries/react/use-report#beside-react).
- **Rules of hooks.** A labelled hook calls more of React's hooks than one without: give the label on every render of a component or on none, as the Compiler and `react-hooks/rules-of-hooks` expect of any hook.

## The lint rules {#lint}

`react-hooks/exhaustive-deps` knows the setter of `useState` and the `dispatch` of `useReducer` as stable by the name of the hook that returned them, as React's are: import the hooks under their own names, not renamed and not through a namespace, and the rule asks for neither in a list of dependencies. The setter really is stable: the same function for the life of the component.

## React Native {#react-native}

The hooks run in React Native as in a browser, and report to `npx rocket-state mcp` on your computer while the agent drives the simulator. Turn the session on in development, with the address the app reaches your computer at. Metro keeps every `import`, used or not: a `require` inside the check is what leaves the session out of a release build.

```ts
if (process.env.NODE_ENV !== 'production') {
  const { reportErrors, rocketStateMcp } =
    require('rocket-state/adapters') as typeof import('rocket-state/adapters');
  // The iOS Simulator reaches your computer at 127.0.0.1; the Android emulator at 10.0.2.2
  rocketStateMcp.enable({ name: 'Orbit Supply', host: '127.0.0.1' });
  reportErrors();
}
```

- **A phone on your Wi-Fi** reports to your computer's address on that network, with the server started as `npx rocket-state mcp --host 0.0.0.0`: [On a server, on a phone](/agent/session#server). An app that posts to `http://` on your network needs its platform to allow it in development: App Transport Security on iOS, cleartext traffic on Android.
- **`reportErrors()` hands every error on** to the handler that was there: the red screen in development is as it was.
- **React Native's `FormData`** is written as its fields, as a browser's is.
- **Fast Refresh** keeps the labels through an edit: the effects it sets up again are a remount, which sends no ending. A `useMemo` whose code you edited is computed again, and reported when its value changed.
- **`origin`** works as in a browser, on React 19.1 and later: React Native's development build has React's owner stack, and the element is React Native's own (`RCTView`), created by your component.

The session's requests show in React Native DevTools' network panel, as any `fetch` of the app does.

## Next.js and other frameworks {#frameworks}

The hooks are client hooks, as React's are: call them in a file marked `'use client'`. The server's render reports nothing, and the browser's commits do; turn the session on in the browser: [Where the hooks run](/libraries/react/setup#where).

<p class="next">Next <a href="/libraries/react/worked-session">A message shown twice, found step by step</a></p>
