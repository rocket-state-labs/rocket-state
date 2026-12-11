---
title: Connect your MobX store
description: Report a MobX store with reportMobxObservable(), turn the session on with rocketStateMcp, connect your coding agent, and try it on a live MobX store in the page.
---

# Connect your store

<p class="lede">One call beside your store and one in your app's entry, both in development only. Below, the real MobX runs in this page with the real adapter: press its buttons and read what your agent would.</p>

<MobxLiveStage />

The store on the stage, as the stage runs it (the buttons call its actions, and a `flow` applies the coupon):

```ts
import { flow, makeAutoObservable, reaction } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

const PRICES: Record<string, { amount: number }> = {
  'fuel-cell': { amount: 40 },
  'heat-shield': { amount: 120 },
};

async function checkCoupon(code: string) {
  await new Promise((resolve) => setTimeout(resolve, 900));
  return { code, percentOff: 10 };
}

class ShopStore {
  items: string[] = [];
  total = 0;
  coupon: string | null = null;
  percentOff = 0;
  user: string | null = null;
  accessToken: string | null = null;

  constructor() {
    makeAutoObservable(this, { applyCoupon: flow });
  }

  get amountDue() {
    return Math.round(this.total * (1 - this.percentOff / 100));
  }

  addItem(id: string) {
    this.items.push(id);
  }

  emptyCart() {
    this.items = [];
  }

  *applyCoupon(code: string) {
    this.coupon = `${code} (checking)`;
    const result: { code: string; percentOff: number } = yield checkCoupon(code);
    this.coupon = result.code;
    this.percentOff = result.percentOff;
  }

  signIn(credentials: { user: string; accessToken: string }) {
    this.user = credentials.user;
    this.accessToken = credentials.accessToken;
  }
}

export const shop = new ShopStore();

// The mystery crate has no price yet: this reaction throws for it
reaction(
  () => shop.items.length,
  () => {
    shop.total = shop.items.reduce((sum, id) => sum + PRICES[id].amount, 0);
  },
  { name: 'updateTotal' },
);

reportMobxObservable(shop, { identify: 'Shop', computeds: ['amountDue'] });
```

What to look for on the stage:

- **The first request carries the whole store.** It is shown as soon as it is connected: its first event changes the whole label.
- **An action is one event**, however many fields it wrote, named as MobX names it and with its arguments: `addItem`, `["fuel-cell"]`.
- **`via: ["updateTotal"]`** on the same event: the reaction of the app that wrote the total as the action ended.
- **`Shop.amountDue`** is a computed value, reported beside the data because `computeds` asks for it.
- **The coupon is two events**, two steps of one call of the flow: `flow: { run, step: 0 }` as it starts, and `step: 1` when the answer arrives, each with the code you applied.
- **Sign in sends a token**, and the session never gets it: in the arguments and in the store, the token is written `{ "__type": "Redacted" }` before it leaves the app. Pick the event and open *What the app sent*.
- **The mystery crate breaks the reaction.** MobX catches what `updateTotal` throws and only prints it; the agent gets `error/mobx reaction` with the reaction's name. `Empty the cart` puts things right.

## `reportMobxObservable()` {#reportmobxobservable}

`reportMobxObservable(store, { identify })` reports what a store holds, and every change of it, under a label. It returns the function that ends the report. It takes any of these:

| You hand it | What the agent reads |
| :-- | :-- |
| A class instance made observable, with `makeAutoObservable(this)` or `makeObservable(this, { ... })` | Its data: the fields, nested observables included. Not its methods, getters or `#private` fields |
| An object made with `observable({ ... })` | Its data, as for a class |
| An observable array, `observable([...])` | The list |
| An `observable.map()` or `new ObservableMap()` | The entries, as a `Map`: `{ "__type": "Map", "value": [["tea", 4]] }` |
| An `observable.set()` or `new ObservableSet()` | The members, as a `Set` |
| A box, `observable.box(value)` | The value |
| A root store that is not observable itself, or a plain object of stores | Each store it holds, as above: [Root stores](/libraries/mobx/stores#root-store) |

```ts
import { observable } from 'mobx';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

export const prices = observable.map<string, number>([['fuel-cell', 40]]);
export const settings = observable({ theme: 'dark', currency: 'EUR' });

reportMobxObservable(prices, { identify: 'Prices' });
reportMobxObservable(settings, { identify: 'Settings' });
```

- **It reads your store; it never writes to it.** It does not wrap your actions or change your classes, and MobX's strictest settings (`enforceActions: 'always'`, `observableRequiresReaction`) have nothing to say about it.
- **Call it once per store**, where the store is made. Two options more choose what is read: [`computeds` and `omit`](/libraries/mobx/options).
- **Decorators** are read whichever way they are written: `makeObservable(this)` with TypeScript's `experimentalDecorators` in MobX 6, and the `@observable accessor` fields of standard decorators, which `toJS` copies from MobX 7.1.0: [what differs by version](/libraries/mobx/releases#by-version).

## Turn the session on {#session}

The session is what your stores report to. Turn it on once, in your app's entry, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

- **Before or after the store**, in any order. A store connected before the session starts is read, and told to it, as it starts.
- **`name`** is what the agent's `status` shows for the app. `port`, `host`, `lru`, `only`, `except` and `redact` are the session's other options: [Turn a session on](/agent/session#mcp-option).
- **Until it is on, the adapter reads nothing of your store**, and does not listen to MobX's spy: [what it costs](/libraries/mobx/privacy-and-cost#cost).

**An app that has Rocket State's pods as well** turns the session on with the DevTools bridge it already uses, and leaves `rocketStateMcp` out. The store reports into that session, beside the pods:

```ts
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: { port: 7717 } });
}
```

## Connect your agent {#agent}

The server ships in the package as `npx rocket-state mcp`. Your agent's client starts it:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Cursor, Codex and any other MCP client take the same command: [Run the server, connect your agent](/agent/connect#clients). Then run your app and ask, in your own words: "Add a fuel cell to the cart and tell me what that changed." The agent calls `status`, acts in the app, and calls `wait_for_event`. How it reads the answer: [What the agent reads](/libraries/mobx/what-the-agent-reads).

## Where the store is made {#where}

| The store is made | What to do |
| :-- | :-- |
| Once, in a module | `reportMobxObservable()` beside it, as above |
| As a root store that holds the others | Report the root store once: [Root stores](/libraries/mobx/stores#root-store) |
| In a component, `useLocalObservable()` or `useState(() => new Store())` | Report it in an effect, which ends the report as the component unmounts: [In a component](/libraries/mobx/stores#in-a-component) |
| For each request, on a server (Next.js, Remix) | Turn the session on in the browser only: the server's stores then read nothing and report nothing |
| In a test | Nothing: with no session on, nothing of the store is read |

## MobX-State-Tree and mobx-keystone {#mobx-state-tree}

`reportMobxObservable()` reads MobX's own observables. A tree of MobX-State-Tree, or a model of mobx-keystone, has snapshots and actions of its own, and is reported through them with [`reportStore()`](/agent/any-store#reportstore) of `rocket-state/adapters`: each library's `getSnapshot` is what the agent reads, its `onSnapshot` says when it changed, and its action listener names the action, with its arguments.

What the agent then reads of a tree: its snapshot under your label, and every change with the action that made it, `{ type: "addItem", args: ["tea"] }`. The flow steps, `via` and the errors of reactions on these pages come from MobX's spy, and are this adapter's. Both recipes, ready to copy: [MobX-State-Tree](/reference/adapters#recipe-mobx-state-tree) and [mobx-keystone](/reference/adapters#recipe-mobx-keystone).

## Out of your production build {#production}

Put the call behind the same check as the session. A production build then carries nothing of Rocket State: not the adapter, not the session, not the sender. The project's own build check bundles an app this way and fails if anything is left.

```ts
import { makeAutoObservable } from 'mobx';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reportMobxObservable } from 'rocket-state/adapters/mobx';

class CartStore {
  items: string[] = [];

  constructor() {
    makeAutoObservable(this);
  }
}

export const cartStore = new CartStore();

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
  reportMobxObservable(cartStore, { identify: 'Cart' });
}
```

Vite and React Native write the check their own way: [the table](/agent/production#production). A production build of MobX has no spy, so an adapter left in it would report no action names in any case. What the adapter costs while it is there: [What never leaves, and what it costs](/libraries/mobx/privacy-and-cost#cost).

<p class="next">Next <a href="/libraries/mobx/what-the-agent-reads">Actions, changes and errors</a></p>
