---
title: Shaping and writing state
description: Recipes for writing to a draft, a draft that saves itself, records by id with a selection, a pod per id, class-based stores, derived values you can write, and undo and redo.
---

# Shaping and writing state

<p class="lede">A pod is written with method calls and holds plain values. These seven recipes give you the other styles (assign to a draft, a draft nothing renders for, a store as a class, records by id with a selection) on top of that, without giving up what it buys: only what changed is written, and only its readers wake.</p>

## Write to a draft {#draft-writes}

`update(pod$, (draft) => { ... })` hands you a copy to change with plain assignments and any array method. It then writes only what you changed, at the deepest pod it can, as one launch. A reader of a field you left alone is not woken.

<<< @/../recipes/patterns/draft-writes.ts#snippet{ts}

<RecipeSource path="patterns/draft-writes.ts" />

The same file has `list.insert`, `list.removeAt`, `list.move` and `list.sort` for the array methods a list pod does not have.

## A draft that saves itself {#autosave-draft}

The draft is a [ref pod](/learn/react/ref-pod#userefpod): typing writes it and renders nothing, and `persist` keeps it across a reload. `useAutosave()` hears each change through `.onChange()`, waits for a pause, and saves with the `onSave` of the latest render, kept in a ref pod of its own. The status is shown, so it is a plain pod, and only the `<Satellite>` around it renders.

<<< @/../recipes/patterns/autosave-draft.tsx#snippet{tsx}

<RecipeSource path="patterns/autosave-draft.tsx" />

## A Map and a Set with a pod per entry {#keyed-collections}

Contacts by id in a `Map`, the ids a user selected in a `Set`, and the selected contacts worked out from the two. Once the app calls [`enableMapsAndSets()`](/learn/state/maps-and-sets#enablemapsandsets), each contact is a pod of its own and each id's selection is followed on its own: renaming one contact wakes what shows that contact, and a toggle wakes that row's checkbox and the selected list. Deleting the selection is one launch.

<<< @/../recipes/patterns/keyed-collections.ts#snippet{ts}

<RecipeSource path="patterns/keyed-collections.ts" />

An app that does not switch `Map` and `Set` pods on can keep records in a plain object keyed by id (`Record<string, Contact>`): `contacts$[id]` is a child pod too. Its ids then share names with the pod's methods, so an id such as `get` or `reset` cannot be reached as a child pod.

## A pod per id {#pod-family}

For state whose ids are not known up front: the draft of each open document, the expanded state of each tree node. One member per key, made the first time it is asked for.

<<< @/../recipes/patterns/pod-family.ts#snippet{ts}

<RecipeSource path="patterns/pod-family.ts" />

When the things live in one list anyway, a list pod is simpler: `todos$[index]` is already a pod per item.

## A store as a class {#class-store}

Private state, read-only pods for the outside, a computed pod where another library has a getter, and methods where it has actions.

<<< @/../recipes/patterns/class-store.ts#snippet{ts}

<RecipeSource path="patterns/class-store.ts" />

## A derived value you can write {#two-way-computed}

A computed pod is read-only. `linked(read, write)` pairs one with what a write to it means: Fahrenheit kept as Celsius, a full name kept as first and last. It can be passed to `usePodValue` and `<Satellite>` like a pod.

<<< @/../recipes/patterns/two-way-computed.ts#snippet{ts}

<RecipeSource path="patterns/two-way-computed.ts" />

## Undo, redo and time travel {#time-travel}

A pod's values are immutable snapshots, so a history is a list of references: nothing is copied, and the parts that did not change are the very same objects in every step.

<<< @/../recipes/patterns/time-travel.ts#snippet{ts}

<RecipeSource path="patterns/time-travel.ts" />

<p class="next">Next <a href="/recipes/structure">Structure and tooling</a></p>
