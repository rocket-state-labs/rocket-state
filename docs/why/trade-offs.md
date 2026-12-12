---
title: Trade-offs, and why we made them
description: Every design choice in Rocket State that costs something, with the reason for it and what it comes to in practice.
---

# Trade-offs, and why we made them

<p class="lede">Every library is a set of choices. These are Rocket State's: what was chosen, why, and what each comes to in practice. Read the last column if you read only one.</p>

## It spends bytes on speed {#bytes}

<Tradeoff>

Rocket State adds <AddedSize /> of gzip to the app it was measured in. Of the nine other libraries measured, <AddedSize smaller /> add less, Legend-State 2 among them: next to it, Rocket State's core is the smaller, with or without persistence, and its React bindings are the larger.

<template #why>

The bytes are the engine: per-field tracking with no selectors, computed pods, and React bindings that keep rendering granular and concurrent rendering safe. A list's rows render without a subscription each, hydration needs no setup, and a render React starts and never commits changes nothing on screen. They are what the speed and memory results are made of.

</template>
<template #practice>

Bytes are paid once per page load; speed is collected on every interaction after it. First paint is the figure that follows bytes most closely, because the benchmark's server compresses the bundle on every request: there Rocket State is <BenchGap metric="43_first-paint" /> from the smallest app. You ship only the entry points you import, and persistence only once you import [`persist()`](/learn/state/persist#persist). Every size, entry by entry against Legend-State, is in [the full benchmark report](/why/report).

</template>
</Tradeoff>

## One request per async pod, not a cache {#requests}

<Tradeoff>

An async pod holds one request and its result. It is not a cache with keys.

<template #why>

One slot means only the newest request can write, so responses cannot arrive out of order, and there are no cache keys to design or invalidate.

</template>
<template #practice>

Create one async pod per resource. For deduplication, background refetching and a cache shared by key, run a data-fetching library beside it: pods need no provider, so both live in the same component.

</template>
<template #recipe>

[A cache of requests by key](/recipes/data#keyed-async-cache) keeps one result per argument and shares requests; [polling and retry](/recipes/data#polling-and-retry), [load more](/recipes/data#load-more) and [optimistic updates](/recipes/data#optimistic-update) are a file each.

</template>
</Tradeoff>

## Writes are calls, not assignments {#writes}

<Tradeoff>

Every change is a call: `.set()`, `.push()`, `.remove()`. You do not assign to state.

<template #why>

A call tells the library exactly which field changed, so it tells exactly the code that read it. Values stay plain and immutable, which is why `React.memo` and dependency arrays keep working.

</template>
<template #practice>

`state$.user.name.set('Ada')` is as short as an assignment, and the path to it is copied for you: you never spread a parent object.

</template>
<template #recipe>

[Write to a draft](/recipes/state#draft-writes) with plain assignments and any array method; only what you changed is written.

</template>
</Tradeoff>

## Loading is state, not Suspense {#loading}

<Tradeoff>

`isLoading`, `isReady` and `error` are pods you read. An async pod does not throw a promise for `<Suspense>`.

<template #why>

State you read behaves the same on every React from 16.8, in React Native and outside React, with no boundary to place and no version to require.

</template>
<template #practice>

The same three reads on every platform: `isLoading`, `error`, `data`. A component that reads only `data` does not re-render when loading starts.

</template>
<template #recipe>

[Suspense for an async pod](/recipes/data#suspense): a hook that suspends until there is data.

</template>
</Tradeoff>

## Some values are stored whole {#whole-values}

<Tradeoff>

A `Date` or a class instance is stored whole. It has no child pods.

<template #why>

Their contents are not plain keys. Reaching inside them would mean guessing, and a state library that guesses is one you cannot predict. A class may also keep private fields, which nothing outside the class can copy, so a write could not make a new one.

</template>
<template #practice>

Replace one with `.set()`, exactly as you replace a string. Plain objects and arrays, which is what state is made of, get a pod per key, and so do a `Map` and a `Set` once you [switch them on](#maps-and-sets).

</template>
<template #recipe>

[A store as a class](/recipes/state#class-store).

</template>
</Tradeoff>

## A `Map` and a `Set` are switched on by the app {#maps-and-sets}

<Tradeoff>

A pod per entry of a `Map` or a `Set` is one call, `enableMapsAndSets()`, made once when the app starts. Until it is made, each is one value.

<template #why>

No bundler can tell whether a pod will ever hold a `Map`, so code reached from `pod()` would be in every app. Behind a switch of its own import path, an app that keeps no `Map` in a pod ships none of it, and every other import keeps the size it had.

</template>
<template #practice>

One line in the file that starts the app, from `rocket-state/collections`, or from `rocket-state/collections/react` when `<Satellite.Each>` lists a `Map` or a `Set`. A call forgotten is found at once: `users$.get(id)` throws an error that names the switch. See [Look things up by key](/learn/state/maps-and-sets#enablemapsandsets).

</template>
<template #recipe>

[A Map and a Set with a pod per entry](/recipes/state#keyed-collections): records by id, a selection, and the list of what is selected.

</template>
</Tradeoff>

## A write makes a new value, not a change to the old one {#copies}

<Tradeoff>

A write copies the object or list it changes, and each one above it up to the root, unless nothing was read since the write before: that write's copy then takes the change. One field of a 100,000-key object, written after a read, is a copy of 100,000 keys; a reducer pod compares the whole state its reducer returns; a persisted pod stores its whole value.

<template #why>

It is what lets every read hand out the stored value itself with no clone, lets `React.memo` and dependency arrays work as they are, and makes the value you kept for an undo never change under you.

</template>
<template #practice>

State is made of small objects, and for those a copy costs less than the bookkeeping that would avoid it. A value is copied once however many writes it gets, until an object or a list is read from any pod: a thousand `push`es in a loop, with nothing read in between, build one list. A listener, a component or a persisted pod reads after every launch, so for bulk work there is still one rule: wrap it in `launchPods()`. A hundred writes to a 100,000-item list then cost one copy and one save, whoever listens.

</template>
<template #recipe>

[Many writes as one draft](/recipes/state#draft-writes) collects changes and applies them in one launch.

</template>
</Tradeoff>

## A pod, once reached, stays {#kept-pods}

<Tradeoff>

`state$.users[id]` is the same pod every time you reach it, for as long as its parent lives, also after the key is deleted. An object whose keys come and go without end (one per request, one per session) keeps a small pod for each key it ever had.

<template #why>

It is what makes a pod safe to keep: in a variable, in a prop, in a satellite that waits for the key to come back. A pod that could go stale behind its holder would be a bug in every component that kept one.

</template>
<template #practice>

Entities that are added and removed are a list, where an item's pod leaves with its item, or a `Map` held whole. Objects with a known set of keys, which is nearly all state, are not affected.

</template>
<template #recipe>

[A pod per id](/recipes/state#pod-family) keeps one pod for each id in a `Map` you own, and `remove(id)` lets it go.

</template>
</Tradeoff>

## Tools read your state; they do not rewrite it {#read-only-tools}

<Tradeoff>

Redux DevTools shows every change and what triggered it, and stepping back in its timeline does not change your app. Every tool the agent has for state only reads.

<template #why>

A debugger or an agent that can write state is a second source of truth, and a second way for state to be wrong.

</template>
<template #practice>

Going back is code you control: `.snapshot()` and `.restore()` for one pod, `restorePods()` for all of them. An agent can inspect your app as much as it likes and cannot break it.

</template>
<template #recipe>

[Undo, redo and time travel](/recipes/state#time-travel) is a list of references you step through, and [one log of every change](/recipes/structure#change-log) records who changed what.

</template>
</Tradeoff>

## A mirrored value reaches a memoized reader one pass later {#synced-second-pass}

<Tradeoff>

`useSyncedPod()` writes its pod while its component renders, so everything rendered in that pass already reads the new value. A child that React skipped in that pass (`React.memo`, same props) is told in the commit and renders right after it, before the browser paints.

<template #why>

React does not let a component ask another one to render while it is rendering. Telling readers in the commit is the earliest moment React allows, and it is early enough that no frame ever shows two values.

</template>
<template #practice>

The one place that can see the gap is the owner's own `useEffect`, which runs between the two passes: it can find the memoized child's DOM one value behind. Read the pod there, not the child's DOM, or measure the DOM in a layout effect of the child.

</template>
<template #recipe>

[Bring props and other hooks into pods](/learn/react/synced-pod#usesyncedpod) has the timeline of one update.

</template>
</Tradeoff>

## The state a page was hydrated with leaves with the page {#hydration-state}

<Tradeoff>

A `<Suspense>` part that React hydrates after a pod changed renders what its HTML shows, so React keeps its DOM and what the user typed into it. The values the pods held when hydration started are kept for that while a hydrated component is on screen. Once the last one has left, the browser may reclaim them.

<template #why>

React never says when a page is hydrated to its last part. Values kept for good would keep a closed page alive, with every document it showed; values dropped at once would cost a part that is about to arrive its HTML. Held weakly, they serve a part that comes late and cost nothing once the page is gone.

</template>
<template #practice>

A page that unmounts its hydrated parts never keeps a closed document alive, and there is nothing for the app to call. The price needs a part that still waits after every hydrated component has left the screen and after the browser has taken the memory back: React then renders that part anew, from the values of now, as it does for any mismatch. It is rare.

</template>
<template #recipe>

[A part of the page that is hydrated later](/learn/react/server-rendering#late-hydration) shows what such a part renders, and how it reads.

</template>
</Tradeoff>

## It is new {#new}

<Tradeoff>

Rocket State is new, and its first releases are pre-releases: alpha, then beta. Until the first full release, a new version may change the API. The libraries it is compared with have years in production.

<template #why>

It is new because what it does is new: state a coding agent can read, with a name on each write you give one, on an engine built to tell only the code that read a field.

</template>
<template #practice>

What age buys is confidence, and that is here by other means: 98% coverage enforced, the whole suite on four React versions for every change, randomized tests against a plain model, and real Next.js and React Native apps built from the published files. It also runs beside the library you have, so trying it costs one screen. While it is a pre-release, pin the exact version you tried, and read the release notes before you move to the next.

</template>
</Tradeoff>

The smaller details behind these, each with its reason, are on [Caveats](/reference/caveats).

<p class="next">Next <a href="/why/report">The full benchmark report</a></p>
