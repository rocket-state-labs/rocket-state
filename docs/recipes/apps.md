---
title: Five apps to copy from
description: A React app, a reducer-based React app, a Node service, a Next.js app and a React Native app, each using Rocket State with Redux DevTools and the MCP server.
---

# Five apps to copy from

<p class="lede">Each app is small enough to read in one sitting and complete enough to start from. All five label their state, name where a user's action writes from, and report to Redux DevTools and the MCP server in development only.</p>

## React {#react}

Every part of the library once, in the place a real app would use it: pods and their fields, computed pods, lists, satellites, launches, persistence, a request with cancellation, and every hook and component.

The roster keeps one pod private, hands out read-only pods, and derives the rest:

<<< @/../recipes/apps/react/src/state/crew.ts#snippet{ts}

A row renders again only for a field it read. The captain's badge is a component of its own, so appointing a captain renders two badges and no row:

<<< @/../recipes/apps/react/src/components/Roster.tsx#snippet{tsx}

<RecipeSource path="apps/react" />

## React with reducers {#react-reducers}

A flight board where every change is an action. The reducer returns a whole new state, and the pod works out which leaves really changed: delaying one flight renders one cell.

<<< @/../recipes/apps/react-reducers/src/flights.ts#snippet{ts}

<RecipeSource path="apps/react-reducers" />

To keep the board across reloads, see [a reducer pod that persists](/recipes/structure#persisted-reducer). For middleware that can stop or change an action, see [middleware that intercepts](/recipes/structure#intercepting-middleware).

## Node {#node}

A service with no browser and no React. Its state is in pods, kept in a JSON file across restarts; a reaction watches the backlog.

<<< @/../recipes/apps/node/src/state.ts#snippet{ts}

The bridge needs no browser either. The process reports to an MCP server of its own, and each request shows up as a write with the route as its origin:

<<< @/../recipes/apps/node/src/server.ts#snippet{ts}

<RecipeSource path="apps/node" />

More on this: [the MCP server on a server](/agent/session#server).

## Next.js {#nextjs}

The App Router, with each kind of state in its place: the server process's own state, per-request state through `usePod` and context, and server data moved into a global pod in the browser only.

<<< @/../recipes/apps/nextjs/app/state/MissionsHydrator.tsx#snippet{tsx}

The browser and the server process each report to an MCP server of their own, so an agent can watch both sides of a request:

<<< @/../recipes/apps/nextjs/instrumentation.ts#snippet{ts}

<RecipeSource path="apps/nextjs" />

The rules behind it are on [Server rendering and Next.js](/learn/react/server-rendering).

## React Native {#react-native}

An Expo app: state kept with AsyncStorage, a screen that waits for it, and a `FlatList` where ticking one step renders one row.

<<< @/../recipes/apps/react-native/src/App.tsx#snippet{tsx}

Metro keeps every import, so the bridge is loaded inside `if (__DEV__)`. The app then reports to the MCP server on your computer, from a simulator or a phone:

<<< @/../recipes/apps/react-native/src/devtools.ts#snippet{ts}

<RecipeSource path="apps/react-native" />

More on this: [React Native](/learn/react/react-native).

<p class="next">Next <a href="/recipes/data">Requests and server data</a></p>
