---
title: What Rocket State's engine adds for a Redux app
description: Rocket State's own state engine, for someone who uses Redux - your reducers run unchanged, components hear of the field they read, and it reports to the same MCP session - and where to start.
---

# What the engine adds

<p class="lede">Everything on these pages works with the Redux you have, and keeps working. Rocket State also has a state engine of its own, built around the same session from the start. Use it for one new screen, or move a slice over when you want to: both run in one app, and report to one agent.</p>

<HubDoor library="redux" guide="/from/redux-toolkit" guide-name="Redux Toolkit" title="Your reducers, read one field at a time">

A slice's reducer runs unchanged in a `reducerPod()`, with the action creators you already wrote. Each field of its state is a pod of its own, so a component hears of the field it reads, and nothing runs for it otherwise.

</HubDoor>

```ts
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { reducerPod } from 'rocket-state/reducer';

const app = createSlice({
  name: 'app',
  initialState: { user: { name: 'Ada' }, todos: [] as string[] },
  reducers: {
    renamed(state, action: PayloadAction<string>) {
      state.user.name = action.payload;
    },
  },
});

// The slice's own reducer, and its own action creators
export const app$ = reducerPod(app.reducer, app.getInitialState(), { identify: 'App' });

app$.dispatch(() => app.actions.renamed('Grace'));
```

## What you get {#what-you-get}

- **No selector work per dispatch.** React Redux runs every mounted `useSelector()` after each dispatch, to see whether its result changed. A component that reads `app$.user.name` is told when that field changes, and at no other time. [The measurements](/why/speed).
- **No store and no provider.** A pod lives in a module of its own; a component imports the one it reads.
- **The agent sees more.** A write of a pod says where it came from once you name it, and every reaction says what woke it: what `triggeredBy` and `origin` add to what you read on these pages. [What the agent reads back](/agent/events#origin).
- **Less ceremony where a slice wants none.** State that needs no actions is a plain pod, and a change is a call: `user$.name.set('Grace')`. [The guide](/from/redux-toolkit#less-ceremony).

## One app, both {#both}

A Redux store and pods report to the one session, side by side, and the agent reads both with the same tools. Turn the session on with the bridge the pods use, and keep the reporter on the store:

```ts
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { pod } from 'rocket-state';
import { reduxReporter } from 'rocket-state/adapters/redux';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';

const cart = createSlice({ name: 'cart', initialState: { items: [] as string[] }, reducers: {} });

export const store = configureStore({
  reducer: { cart: cart.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});

export const theme$ = pod('dark', { identify: 'Theme' });

if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ mcp: {} });
}
```

The guide for moving over, one slice at a time, with each of Toolkit's pieces and what it becomes: [Coming from Redux Toolkit](/from/redux-toolkit). The agent's side of every library, the engine's included: [the Agent section](/agent/).

<p class="next">Back to <a href="/libraries/redux/">Your Redux store, read by your coding agent</a></p>
