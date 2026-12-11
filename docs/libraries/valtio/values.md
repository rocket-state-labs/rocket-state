---
title: Getters, refs, Maps and Sets in a Valtio state
description: What a coding agent reads of the values Valtio treats in a way of its own - getters, class instances, ref(), proxyMap(), proxySet(), and a Map, a Set or a Date of the language.
---

# Getters, refs, Maps and Sets

<p class="lede">A Valtio state holds more than plain objects: getters that compute, values kept out of the proxy with <code>ref()</code>, <code>proxyMap()</code> and <code>proxySet()</code>. Your agent reads each as your components see it in a snapshot. This page is what each becomes, and the writes Valtio never announces.</p>

Every value below is what `get_state` returned for this proxy:

```ts
import { proxy, ref } from 'valtio';
import { proxyMap, proxySet } from 'valtio/utils';
import { reportValtioProxy } from 'rocket-state/adapters/valtio';

class Order {
  lines = [40, 120];
  get sum(): number {
    return this.lines.reduce((total, line) => total + line, 0);
  }
}

export const shop = proxy({
  items: ['fuel-cell'],
  get count(): number {
    return this.items.length;
  },
  order: new Order(),
  tags: proxySet(['new']),
  ratings: proxyMap([['fuel-cell', 5]]),
  plainSet: new Set<string>(),
  due: new Date(Date.UTC(2026, 11, 24)),
  canvas: ref({ zoom: 1 }),
});

reportValtioProxy(shop, { identify: 'Shop' });
```

<HubResult tool="get_state" open="state.Shop" result='{"cursor":"177767773-177767772001","state":{"Shop":{"items":["fuel-cell"],"count":1,"order":{"lines":[40,120]},"tags":{"__type":"Set","value":["new"]},"ratings":{"__type":"Map","value":[["fuel-cell",5]]},"plainSet":{"__type":"Set","value":[]},"due":{"__type":"Date","value":"2026-12-24T00:00:00.000Z"},"canvas":{"zoom":1}}}}'>
<template #count>A getter of the object: the value it gives, worked out again for every report.</template>
<template #order>A class instance: its own fields. Its getter <code>sum</code> is on the class, not the object, and is not reported.</template>
<template #tags>A <code>proxySet()</code>: a <code>Set</code>, with its members.</template>
<template #ratings>A <code>proxyMap()</code>: a <code>Map</code>, with its entries.</template>
<template #plainSet>A <code>Set</code> of the language: written as it is, but Valtio announces no change inside it.</template>
<template #due>A <code>Date</code>, as its ISO string.</template>
<template #canvas>A <code>ref()</code>: written as it is when the state is reported.</template>
</HubResult>

## Getters {#getters}

A getter written on the state's object is reported as the value it gives, beside the fields it reads, and it changes in the same event:

<HubRows tool="list_events" call='detail: "changes"'>
<HubRow type="valtio/Shop" changes='Shop.items[1] → "heat-shield", Shop.count 1 → 2' />
</HubRows>

- **A getter of a class is on its prototype**, as `Order`'s `sum` is: Valtio's snapshot leaves it out, and so does the report. `select` can read it and report it: [a class getter](/libraries/valtio/options#class-getters).
- **A getter that throws** (an average of no items) makes Valtio's own `snapshot()` throw. That report is not made, and nothing is thrown into your app; the next turn in which the getter gives a value is reported. In what `select` returns, or in a plain object inside a `ref()`, a getter that throws is written `{ "getterThrew": <the error> }` in its place, and the rest is reported.

## `ref()` {#ref}

A value in a `ref()` is kept out of the proxy: Valtio does not watch inside it, and announces no change made there. The adapter writes it as it is whenever it reports the state, so a change inside a `ref()` reaches the agent with the next change Valtio does announce, under that change:

<HubResult tool="wait_for_event" call='since: "177767773-177767772004", timeoutMs: 300' result='{"events":[],"cursor":"177767773-177767772004","timedOut":true}' caption="canvas.zoom = 2 inside the ref(), with the plain Set and the Date changed in place.">
<template #events>Nothing: Valtio announced none of the three writes, and no component rendered again either.</template>
<template #timedOut>The wait ran out. With the app connected, no event means no change Valtio saw.</template>
</HubResult>

The next write Valtio does announce, `shop.items.push('antenna')`, carries all three, each with its value before and after:

<HubResult tool="list_events" call='since: "…", detail: "changes"' open="events.0" result='{"events":[{"id":177767772005,"msSinceSessionStart":437,"type":"valtio/Shop","changes":[{"path":"Shop.items[2]","after":"antenna"},{"path":"Shop.count","before":2,"after":3},{"path":"Shop.plainSet","before":{"__type":"Set","value":[]},"after":{"__type":"Set","value":["fuel-cell"]}},{"path":"Shop.due","before":{"__type":"Date","value":"2026-12-24T00:00:00.000Z"},"after":{"__type":"Date","value":"2026-12-31T00:00:00.000Z"}},{"path":"Shop.canvas.zoom","before":1,"after":2}]}],"cursor":"177767773-177767772005"}'>
<template #changes>The push and the getter, then the three writes made before it, in place, which nobody heard of when they were made.</template>
</HubResult>

- **A `ref()` of a large object or a DOM node is written in full** at every report. Leave it out with [`select`](/libraries/valtio/options#select).
- **An undo history kept in a `ref()`** (as `valtio-history` keeps one) is the same: reported whole, every turn. [Leave it out](/libraries/valtio/options#history).
- A value that contains itself is written `{ "__type": "Circular" }` where it meets itself again.

## `proxyMap()` and `proxySet()` {#proxymap}

They are proxies, so Valtio announces every change, and the adapter reports them as a `Map` and a `Set`. The server compares a `Map` entry by entry, by its key, and a `Set` as a whole:

<HubRows tool="list_events" call='detail: "changes"' caption="tags.add('sale'), then ratings.set('heat-shield', 4).">
<HubRow type="valtio/Shop" changes='Shop.tags { __type: "Set", value: ["new"] } → { __type: "Set", value: ["new", "sale"] }' />
<HubRow type="valtio/Shop" changes='Shop.ratings.get("heat-shield") → 4' />
</HubRows>

A path into a `Map` reads as code reads it: `Shop.ratings.get("heat-shield")`. A `proxyMap()` or a `proxySet()` reported on its own, as the whole state, is a `Map` or a `Set` at the label. (On Valtio 1.2.9 to 1.7.2 both are written `{}`, as Valtio's own JSON of them is: [Tested releases](/libraries/valtio/releases#by-version).)

## A `Map`, a `Set` or a `Date` of the language {#plain-collections}

Valtio makes a proxy of plain objects and arrays, and keeps a `Map`, a `Set` or a `Date` of the language as it is, as it keeps a `ref()`. `set.add()`, `map.set()` or `date.setDate()` change it in place and tell nobody: no component renders again, and no event follows. The agent reads it as above: no event after the click, and the next change carries the value.

When a change of one should show on screen, make it a `proxyMap()` or a `proxySet()`, or put a new one in its place: `shop.due = new Date(...)`. The agent finding one, step by step: [A write Valtio never saw](/libraries/valtio/worked-session).

<p class="next">Next <a href="/libraries/valtio/promises">Promises in the state</a></p>
