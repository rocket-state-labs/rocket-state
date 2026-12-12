---
title: MobX root stores, labels and endings
description: How the MCP server shows a MobX root store and the stores it holds, several stores, a store made in a component or made twice, and a report that ends.
---

# Root stores, labels and endings

<p class="lede">A label is the name the agent asks for, and it always shows one store: the one your app is using. A root store is reported whole, under one label; a store made in a component is reported while it is on screen; a store that goes away says so.</p>

## A root store {#root-store}

MobX's own documentation keeps an app's stores in a root store: a plain class, not observable itself, whose members are the stores, each holding the root store back. Report the root store once. The adapter copies it member by member, each store as `toJS` copies it, and hears every change of every store it holds:

```ts
import { makeAutoObservable } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

class ApiClient {
  baseUrl = 'https://api.orbit.example';
}

class CartStore {
  items: string[] = [];

  constructor(readonly rootStore: RootStore) {
    makeAutoObservable(this, { rootStore: false });
  }

  addItem(id: string) {
    this.items.push(id);
  }
}

class UserStore {
  name = 'Ada';

  constructor(readonly rootStore: RootStore) {
    makeAutoObservable(this, { rootStore: false });
  }
}

export class RootStore {
  api = new ApiClient();
  cart = new CartStore(this);
  user = new UserStore(this);
}

export const rootStore = new RootStore();

// The API client is not state: left out, and never read
reportMobxObservable(rootStore, { identify: 'Root', omit: ['api'] });
```

<HubResult tool="get_state" call='path: "Root"' open="state" result='{"cursor":"57733987380-57733987379003","path":"Root","state":{"cart":{"rootStore":{"__type":"Circular"},"items":[]},"user":{"rootStore":{"__type":"Circular"},"name":"Ada"}}}'>
<template #cart>Each store it holds, by the member's name. Its reference back to the root store is written <code>Circular</code>, not the whole tree again.</template>
</HubResult>

<HubRows tool="wait_for_event" call='detail: "changes"' caption="A change of a store the root holds is an event of the root's label, with its action.">
<HubRow type="mobx/Root" action='addItem  args: ["fuel-cell"]' changes='Root.cart.items[0] → "fuel-cell"' />
</HubRows>

- **What is copied**: each own member of the root, each store with `toJS`; plain objects and arrays inside a member that is not observable are copied through. Methods and other functions are left out.
- **What is heard**: every change of every observable it read. A change of a member that is not observable is copied with the next change, and is not an event of its own.
- **`omit`** leaves out a member by its name, unread: an API client, a cache, the services a store is handed. [`omit`](/libraries/mobx/options#omit).
- **A plain object of stores works the same**: `reportMobxObservable({ cart: cartStore, user: userStore }, { identify: 'Stores' })`.
- **What holds no observable at all** is reported once, and says so on the console in development, once:

```text
Rocket State: no MobX observable in "Settings", so no change of it is reported. Pass an
observable, or an object whose members are observable stores.
```

## Several stores {#several}

Give each store its own label, or report the root that holds them under one; both are read the same way. Every label reports to the one session, beside the stores of any other library and Rocket State's pods:

- **One action, every store it touched**: each label that changed has its event, with the same action. An observable two reported stores share (an `owner` both hold) is reported in both.
- **`status` lists every label**, with its source, how many events it has, and how long since it changed.
- **`only` and `except`**, options of the session, keep a whole store in or out by its label: `rocketStateMcp.enable({ except: ['Catalog'] })`.

## In a component {#in-a-component}

A store made in a component, with `useLocalObservable()` or `useState(() => new Store())`, lives as long as the component. Report it in an effect: the function `reportMobxObservable()` returns ends the report as the component unmounts, and the agent is told the label ended.

```tsx
import React, { useEffect } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

export const CouponForm = observer(function CouponForm() {
  const form = useLocalObservable(() => ({
    code: '',
    setCode(code: string) {
      this.code = code;
    },
  }));
  // (`setCode` is a function in the state from MobX 6.2: `omit` leaves it out)
  useEffect(() => reportMobxObservable(form, { identify: 'CouponForm', omit: ['setCode'] }), [form]);
  return <input value={form.code} onChange={(event) => form.setCode(event.target.value)} />;
});
```

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="mobx/CouponForm" action='ObservableObject@2.setCode  args: ["ORBIT10"]' changes='CouponForm.code "" → "ORBIT10"' />
</HubRows>

The action is named as MobX names the method of an object `useLocalObservable()` made: [the names](/libraries/mobx/what-the-agent-reads#actions). Several instances of one component on screen at once each need a label of their own (`CouponForm ${id}`): under one label, the server shows the one that changed last.

## A store made again {#made-again}

The server keeps one value per label. When two stores report under one label, the label shows the one that was **made or changed last**, and the other goes quiet until it changes. That is what a store made again needs: React's StrictMode runs a `useState` initializer twice, hot reload runs a store's module again, and your app goes on with one of the two.

MobX adds one condition. A MobX store is watched only for a session, so the quiet one takes its label back only if it was watched when it lost it: **turn the session on as the app starts**, before such stores are made, or give each its own label. A session that starts later is told of the label's holder alone.

In development, the first time a label is taken this way while a session is on, the console says so:

```text
Rocket State: two stores are reported as "Counter" (mobx, then mobx); the server shows the one
that changed last. Give each its own label, or stop reporting the one not in use. (Under
React's StrictMode, a store made in a useState initializer is made twice.)
```

Once per label, for the first three labels of a program, then once that more are not listed. With no session on it says nothing; if two stores still share the label when a session starts, it says so then.

## Ending a report {#ending}

Call the function `reportMobxObservable()` returned. The store goes on working; the adapter lets go of everything it read, and of MobX's spy once no store is watched. While a session is on, the agent is told the label ended:

<HubRows tool="wait_for_event" call='since: "…"'>
<HubRow type="mobx/Root" flag="ended" />
</HubRows>

`get_state` no longer shows the label, and answers a path of it with when it ended rather than "nothing at"; `status` says when:

<HubResult tool="status" open="labels.0" result='{"running":true,"url":"http://127.0.0.1:49294","appsReportTo":"http://127.0.0.1:49294/events","connected":true,"app":"Orbit Supply","sessionStarted":"2026-12-11T18:19:44.813Z","lastReportReceived":"2026-12-11T18:19:45.075Z","cursor":"57733987380-57733987379005","eventsHeld":5,"eventLimit":100,"eventsDroppedOverLimit":0,"eventsNeverReceived":0,"unchangedReportsNotStored":0,"errorEvents":0,"labels":[{"label":"Root","source":"mobx","events":5,"msSinceLastChange":106,"ended":"at event 57733987379005: its report was stopped, and get_state no longer shows it"}],"labelledPods":[]}'>
<template #ended>Since which event, and why the label is gone from the state.</template>
</HubResult>

- **Calling it again does nothing.** A store reported under the label afterwards brings the label back.
- **The end of a report that had lost its label tells the server nothing**: the label is the other store's.
- **When to call it**: when a store goes away while the program goes on (a component's store, a store per request on a server, the store of one test), so that the agent is not shown a store nobody uses.

<p class="next">Next <a href="/libraries/mobx/options">Choose what is reported</a></p>
