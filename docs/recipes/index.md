---
title: Recipes
description: Five apps and twenty patterns built with Rocket State, in the repository, type-checked and tested against the library, to read and to copy.
---

# Recipes

<p class="lede">Working code to copy from. Five small apps that use Rocket State the way a real project does, and twenty patterns for the places where another library has something built in and Rocket State hands you the parts.</p>

The recipes live in the repository, in [`recipes/`](https://github.com/rocket-state-labs/rocket-state/tree/main/recipes). They are not part of the package: nothing here is installed with `rocket-state` or adds a byte to your bundle. Each is type-checked and tested against the library's source on every change, so a recipe cannot fall behind the API.

## Apps {#apps}

Each app has Redux DevTools and the MCP server wired in: on in development, absent from a production build, the shared pods labelled and the writes a user's action makes given an origin.

<Cards>
  <Card title="React" href="/recipes/apps#react" tag="Vite">Every part of the library once, where a real app would use it.</Card>
  <Card title="React with reducers" href="/recipes/apps#react-reducers" tag="Vite">A board changed only by actions, with middleware and derived state.</Card>
  <Card title="Node" href="/recipes/apps#node" tag="No browser">A service's state in pods, kept in a file, visible to your agent.</Card>
  <Card title="Next.js" href="/recipes/apps#nextjs" tag="App Router">Server state, per-request state, hydration, and an agent on both sides.</Card>
  <Card title="React Native" href="/recipes/apps#react-native" tag="Expo">AsyncStorage, a list that renders one row, the agent on a simulator.</Card>
</Cards>

## Patterns {#patterns}

One file each, with a test beside it. The page shows the part that matters; the link under it goes to the whole file.

<Cards>
  <Card title="Requests and server data" href="/recipes/data">A cache by key, polling and retry, endless lists, optimistic updates, Suspense.</Card>
  <Card title="Shaping and writing state" href="/recipes/state">Drafts, a draft that saves itself, records by id with a selection, a pod per id, class stores, two-way values, undo.</Card>
  <Card title="Structure and tooling" href="/recipes/structure">A change log, middleware that intercepts, persisted reducers, migrations, scoped state.</Card>
</Cards>

## Run one {#run}

Outside the repository an app runs the usual way: `npm install`, then its `dev` or `start` script. Inside the repository the two Vite apps run against the library's source:

```bash
pnpm exec vite --config recipes/vite.config.ts recipes/apps/react
```

And this is the check that keeps every recipe honest:

```bash
pnpm recipes:check
```

<p class="next">Next <a href="/recipes/apps">Five apps to copy from</a></p>
