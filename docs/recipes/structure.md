---
title: Structure and tooling
description: Recipes for a log of every change, middleware that intercepts actions, a persisted reducer, storage migrations, scoped state, deferred readers, Show and Switch, and an observer wrapper.
---

# Structure and tooling

<p class="lede">How an app is put together around its state: where changes are recorded, what stands between an action and the reducer, what survives a reload and a new release, and which part of the tree a piece of state belongs to.</p>

## One log of every change {#change-log}

The DevTools bridge already reports every labelled change in one stream: what made it, the `origin` it was given, what triggered a reaction, and the state afterwards. It talks to whatever object sits where the Redux DevTools extension would be, so an audit log is that object. A real extension keeps receiving everything.

<<< @/../recipes/patterns/change-log.ts#snippet{ts}

<RecipeSource path="patterns/change-log.ts" />

## Middleware that intercepts {#intercepting-middleware}

A reducer pod's own middleware observes each dispatch after the state is applied. This puts a chain in front of the reducer instead, with the contract Redux middleware has: change an action, hold it back, stop it, or run a function in its place.

<<< @/../recipes/patterns/intercepting-middleware.ts#snippet{ts}

<RecipeSource path="patterns/intercepting-middleware.ts" />

## A reducer pod that persists {#persisted-reducer}

A persisted pod holds the stored copy, the reducer pod starts from it, and middleware writes each new state back. Storage that answers later, such as React Native's AsyncStorage, is applied when it arrives.

<<< @/../recipes/patterns/persisted-reducer.ts#snippet{ts}

<RecipeSource path="patterns/persisted-reducer.ts" />

## Stored state across releases {#versioned-storage}

A persisted pod already keeps the default of a field you add later. For a field that was renamed, moved or changed type, wrap the storage: this one stores a version beside the value and runs your `migrate` on the way in.

<<< @/../recipes/patterns/versioned-storage.ts#snippet{ts}

<RecipeSource path="patterns/versioned-storage.ts" />

The same file has storage for the session, a wrapper that writes at most once per pause, and the two lines that AsyncStorage and MMKV need.

## State for one part of the tree {#scoped-state}

A pod in a module is one value for the whole app. For a widget that appears twice on a page, or a wizard, put the pods in a context. The context carries the pods, which never change, so providing them renders nothing, and reading stays as fine-grained as ever.

<<< @/../recipes/patterns/scoped-state.tsx#snippet{tsx}

<RecipeSource path="patterns/scoped-state.tsx" />

## Keep typing smooth while a slow reader follows {#deferred-reads}

React applies a pod's update at once, so that every reader stays consistent. To keep an input responsive while an expensive list catches up, let the reader lag, not the write.

<<< @/../recipes/patterns/deferred-reads.tsx#snippet{tsx}

<RecipeSource path="patterns/deferred-reads.tsx" />

## `<Show>` and `<Switch>` {#reactive-components}

Conditional rendering that follows a pod and re-renders only when the answer changes: a few lines on top of `usePodValue`.

<<< @/../recipes/patterns/reactive-components.tsx#snippet{tsx}

<RecipeSource path="patterns/reactive-components.tsx" />

## A component that follows whatever it reads {#observer}

If you come from MobX's `observer()` or Valtio's `useSnapshot()`, this gives that style back: the component's body runs inside a `<Satellite>`, so every `.get()` in it is tracked.

<<< @/../recipes/patterns/observer.tsx#snippet{tsx}

<RecipeSource path="patterns/observer.tsx" />

<p class="next">Back to <a href="/recipes/">all recipes</a></p>
