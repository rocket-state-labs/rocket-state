---
title: Labels, families and several RecoilRoots
description: How identify names each atom and selector or leaves it out, how members of an atomFamily and a selectorFamily are described and labelled, and how two RecoilRoots holding the same keys are told apart.
---

# Labels, families and roots

<p class="lede">A label is the name the agent asks for. By default it is the key you gave the atom, which you already search your code by. <code>identify</code> lets you make a family's members readable, tell two roots apart, or leave a node out.</p>

## `identify` {#identify}

```ts
import type { RecoilNodeDescription } from 'rocket-state/adapters/recoil';

type Identify = (key: string, description: RecoilNodeDescription) => string | undefined;
```

A prop of `<ReportRecoilState />` and an option of `useReportRecoilState()`. It is handed each node's key, and what the reporter knows of it, and returns the label, or `undefined` to leave the node out:

```tsx
import React from 'react';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';

export function Reporter() {
  return (
    <ReportRecoilState
      selectors
      identify={(key, { type, family }) => {
        if (key === 'draft') {
          return undefined; // left out
        }
        if (family !== undefined) {
          return `${family.key} ${JSON.stringify(family.parameter)}`;
        }
        return type === 'selector' ? `${key} (selector)` : key;
      }}
    />
  );
}
```

- **Asked once per key**, the first time the node is reported, and never again for it: the answer is kept.
- **`description.type`** is `'atom'` or `'selector'`, and **`description.family`** names the family of a member, below.
- **`undefined` leaves the node out**: it is never sent, its value is not kept, and a session that starts later is told nothing of it.
- **An `identify` that throws** leaves that key out, and the others go on: it runs inside Recoil's transaction, and the reporter never throws into it.

What leaving a key out does, with two roots of an editor:

<HubCompare before="Without it" after="identify: (key) => (key === 'draft' ? undefined : key)">
<template #before>
<HubRow type="recoil/draft" changes='draft → ""' />
<HubRow type="recoil/coupon" changes="coupon → null" />
<HubRow type="recoil/draft#2" changes='draft#2 → ""' />
</template>
<template #after>
<HubRow type="recoil/coupon" changes="coupon → null" />
</template>
</HubCompare>

## Families {#families}

A member of an `atomFamily` or a `selectorFamily` is a node of its own, with a key Recoil writes: the family's key, then the parameter. Each member is a label of its own, and is reported as an atom or a selector is: when it is first set, or at the next transaction after it is first read.

| The member | Its key, the default label | `description.family` |
| :-- | :-- | :-- |
| `todoFamily({ id: 3 })` | `todo__{"id":3}` | `{ key: 'todo', parameter: { id: 3 } }` |
| `todoFamily(2)` | `todo__2` | `{ key: 'todo', parameter: 2 }` |
| `lineView({ sku: 'A1' })`, a `selectorFamily` | `line__selectorFamily/{"sku":"A1"}/0` | `{ key: 'line', parameter: { sku: 'A1' } }` |

The parameter is read back from the key, as JSON reads it: a `Date` is its ISO string, a `Map` an object, a `Set` an array. A `selectorFamily` parameter that is no JSON (a function) is the text Recoil wrote for it. An atom of your own whose key ends in `__` and JSON (`retry__2`) is described as a member too: the key is all Recoil says of a node.

The labels read better without Recoil's infix, and the pattern of the first sample does that. It also makes plain a bug only a family has, two members where you meant one: a quantity set with the product's id as a number, and read with the id a router handed over, as a string.

<HubCompare before="Without identify" after="identify: family.key and the parameter as JSON">
<template #before>
<HubRow type="recoil/quantity__&quot;7&quot;" changes='quantity__"7" → 1' />
<HubRow type="recoil/quantity__7" changes="quantity__7 → 2" />
</template>
<template #after>
<HubRow type="recoil/quantity &quot;7&quot;" changes='quantity "7" → 1' />
<HubRow type="recoil/quantity 7" changes="quantity 7 → 2" />
</template>
</HubCompare>

`find_in_state` finds both in one call, by a part of their labels:

<HubResult tool="find_in_state" call='text: "quantity", in: "keys"' open="matches.1" result='{"cursor":"13179294440-13179294439002","matches":[{"path":"quantity \"7\"","on":"key","value":1},{"path":"quantity 7","on":"key","value":2}]}'>
<template #path>Two members of one family: <code>7</code> and <code>"7"</code> are two parameters to Recoil.</template>
</HubResult>

## Several roots {#several-roots}

Each `<RecoilRoot>` is a store of its own, holding atoms of the same keys. Give each root a reporter. The root that reports a key first has the label; the other reports it with a number, `draft#2` (then `#3`, the lowest number free):

<HubCompare before="Two roots, no identify" after="identify: (key) => `Editor ${key}`, and `Preview ${key}`">
<template #before>
<HubRow type="recoil/draft" changes='draft "" → "Hello"' />
<HubRow type="recoil/draft#2" changes='draft#2 "" → "Hi"' />
</template>
<template #after>
<HubRow type="recoil/Editor draft" changes='Editor draft "" → "Hello"' />
<HubRow type="recoil/Preview draft" changes='Preview draft "" → "Hi"' />
</template>
</HubCompare>

- **A number is a clue.** A label with `#2` that you did not expect means a second root holds that atom: a component wrapped in a `<RecoilRoot>` of its own writes to that root, and the rest of the app never sees it. [The worked session](/libraries/recoil/worked-session) is an agent finding one.
- **Name the roots** with `identify` when you mean to have several, so that a label says which.
- **When a root's reporter unmounts**, its labels end, and the next root that reports the key takes the bare label.
- **Two keys `identify` gives one label** are numbered the same way.

## Ending, and StrictMode {#ending}

Unmounting the reporter ends every label it reported: the agent is told each ended, and `get_state` no longer shows them. The root goes on working, and its state is not reported until a reporter mounts again.

- **StrictMode** (React 18, in development) unmounts and mounts the reporter right after it first mounts. That is not an ending: the reports go on, and each change is reported once.
- **A reporter that replaces another in the same commit** (a `key` that changed) takes the labels the other ended.

## One label shows one thing {#shared-label}

The server keeps one value per label, whichever library reports it. If a store of another library is reported under a label an atom has (`reportStore(..., { identify: 'count' })`), the label shows the one that connected or changed last: the store takes it, and the atom takes it back as it changes. In development the console says so, once per label. Give each its own label.

<p class="next">Next <a href="/libraries/recoil/privacy-and-cost">What never leaves, and what it costs</a></p>
