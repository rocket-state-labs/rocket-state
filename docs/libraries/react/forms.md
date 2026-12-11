---
title: Forms, actions and optimistic updates, read by your agent
description: What a coding agent reads of React 19's useActionState and useOptimistic - a form's fields as the action, the password redacted, isPending, Server Functions left as they are, and an optimistic update that settled, converged or rolled back.
---

# Forms and optimistic updates

<p class="lede">React 19's forms run on actions, and what they do happens between a click and a server's answer, where no screenshot looks. The agent reads it: the fields a form sent, the request in flight, the answer it led to, and an optimistic update that the server confirmed, or that rolled back.</p>

## `useActionState` {#useactionstate}

Give it a label as one more, last argument; it is reported as `{ state, isPending }`:

```tsx
import React from 'react';
import { useActionState } from 'rocket-state/adapters/react';

async function signIn(_message: string, form: FormData): Promise<string> {
  const response = await fetch('/api/sign-in', { method: 'POST', body: form });
  return response.ok ? `Welcome ${String(form.get('email'))}` : 'Try again';
}

export function SignIn() {
  const [message, submit, isPending] = useActionState(signIn, '', { identify: 'Sign-in' });
  return (
    <form action={submit}>
      <input name="email" type="email" />
      <input name="password" type="password" />
      <input name="remember" type="checkbox" />
      <button disabled={isPending}>Sign in</button>
      <output>{message}</output>
    </form>
  );
}
```

A submission is two commits, and two events. The first, as the request leaves:

<HubResult tool="wait_for_event" call='detail: "changes"' open="events.0" result='{"events":[{"id":52586696965002,"msSinceSessionStart":39,"type":"useActionState/Sign-in","action":{"email":"ada@example.com","password":{"__type":"Redacted"},"remember":"on"},"changes":[{"path":"Sign-in.isPending","before":false,"after":true}]}],"cursor":"52586696966-52586696965002","timedOut":false}'>
<template #type>The hook and its label.</template>
<template #action>The form's fields, by name. The password never left the app: its value is redacted as the event is written down, in the app.</template>
<template #changes>The request is in flight.</template>
</HubResult>

And the second, as React commits the answer:

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="useActionState/Sign-in" action='{ email: "ada@example.com", password: { __type: "Redacted" }, remember: "on" }' changes='Sign-in.state "" → "Welcome ada@example.com", Sign-in.isPending true → false' />
</HubRows>

- **The action is what the dispatch function was called with.** A commit that is pending lists the payloads dispatched since the last commit (the request in flight); the commit that is no longer pending lists every payload React then applied, in order: one, or `{ batched: [first, second] }`, a hundred at most.
- **An async action's state is reported when React commits it**, not when its promise settles.
- **An action that throws or rejects** makes React throw to the nearest error boundary, which unmounts the component, and its label ends; [`reportRootErrors()`](/libraries/react/errors) reports the error.

## A form's fields {#formdata}

A `FormData` is written as its entries, by name, never as `{}`:

| In the form | What the agent reads |
| :-- | :-- |
| A field | `email: "ada@example.com"` |
| A name sent more than once (checkboxes, a multiple select) | The list of its values, in order: `tags: ["tea", "milk"]` |
| A file | A tag of its `name`, `size` and `type`; its content is never read |
| A field named like a secret (`password`, `token`, `apiKey`) | `{ "__type": "Redacted" }`, before it leaves the app: [redaction](/libraries/react/privacy-and-cost#redaction) |
| React's own fields of a server-rendered form (`$ACTION_ID_…`, `$ACTION_KEY`) | Left out: they are React's, not the app's |

Arguments bound to the action function (`signIn.bind(null, userId)`) reach it before the previous state, never through the dispatch function: they are not shown.

## Called from a button {#payload}

The dispatch function may be called with any payload, inside a transition. Then the component whose element's handler called it is the `origin`, as for `useState`:

```tsx
import React from 'react';
import { useActionState } from 'rocket-state/adapters/react';

async function addToCart(items: string[], item: string): Promise<string[]> {
  await fetch('/api/cart', { method: 'POST', body: item });
  return [...items, item];
}

export function ProductCard() {
  const [items, add, isPending] = useActionState(addToCart, [] as string[], { identify: 'Cart' });
  return (
    <button disabled={isPending} onClick={() => React.startTransition(() => add('fuel-cell'))}>
      Add ({items.length} in the cart)
    </button>
  );
}
```

<HubRows tool="list_events" call='detail: "changes"'>
<HubRow type="useActionState/Cart" origin="ProductCard" action='"fuel-cell"' changes="Cart.isPending false → true" />
<HubRow type="useActionState/Cart" origin="ProductCard" action='"fuel-cell"' changes='Cart.state[0] → "fuel-cell", Cart.isPending true → false' />
</HubRows>

A form's `action`, which React calls itself, has no origin.

## Server Functions {#server-functions}

The action function is handed to React as it is, and called only by React, once per dispatch, in StrictMode too. A Server Function passed as the action reaches React untouched, so a form a server renders still posts to it before the JavaScript has loaded. The payloads are noted at the dispatch function the hook returns, which carries React's own fields:

```tsx
import React from 'react';
import { useActionState } from 'rocket-state/adapters/react';

// In an app, a Server Function: `'use server'` in its own file
declare function subscribe(message: string, form: FormData): Promise<string>;

export function Newsletter() {
  const [message, submit] = useActionState(subscribe, '', '/newsletter', { identify: 'Newsletter' });
  return (
    <form action={submit}>
      <input name="email" type="email" />
      <button>Subscribe</button>
      <p>{message}</p>
    </form>
  );
}
```

With a `permalink`, the label is the fourth argument, also after a `permalink` of `undefined`. What the server does with the form is the server's: the agent reads the fields that left, and the state the answer led to.

## `useOptimistic` {#useoptimistic}

Reported as `{ state, isOptimistic }`: `state` is what the component shows, and `isOptimistic` is `true` while that is not the value passed in, an update the server has not confirmed:

```tsx
import React from 'react';
import { useOptimistic, useState } from 'rocket-state/adapters/react';

declare function saveLike(): Promise<number>;

function LikeButton({ onLike }: { onLike: () => void }) {
  return <button onClick={onLike}>Like</button>;
}

export function Post() {
  const [likes, setLikes] = useState(10, { identify: 'Likes' });
  const [shownLikes, addLike] = useOptimistic(likes, (count: number, step: number) => count + step, {
    identify: 'Likes shown',
  });
  function like() {
    React.startTransition(async () => {
      addLike(1);
      const saved = await saveLike();
      // After an `await`, a state update must be marked as part of the transition again
      React.startTransition(() => setLikes(saved));
    });
  }
  return (
    <>
      <LikeButton onLike={like} />
      <p>{shownLikes}</p>
    </>
  );
}
```

- **With a reducer, the action lists what the setter was given** since the last commit of the component: `1` here, or `{ batched: [first, second] }`. Without one, the setter is given the next state, and no action is listed: the change shows the state.
- **The origin** is the component whose element's handler called the setter, inside its transition before any `await`, as for `useState`.
- **The reducer is handed to React as it is.** React calls it again for every update still pending at every render; the adapter never calls it.

## Settled, converged or rolled back {#settled}

When the Action an update was made in finishes, React drops the optimistic state. The commit that shows the value passed in again, with no setter call, has the origin `settled`, and its `state` says how it ended. A like whose request failed and saved nothing:

<HubRows tool="list_events" call='detail: "changes"' caption="Rolled back: the screen went back to 10.">
<HubRow type="useOptimistic/Likes shown" origin="LikeButton" action="1" changes="Likes shown.state 10 → 11, Likes shown.isOptimistic false → true" />
<HubRow type="useOptimistic/Likes shown" origin="settled" changes="Likes shown.state 11 → 10, Likes shown.isOptimistic true → false" />
</HubRows>

And a message the server saved, whose confirmed value arrived in the transition:

<HubRows tool="list_events" call='detail: "changes"' caption="Converged: the value passed in now holds what was shown.">
<HubRow type="useOptimistic/Messages shown" origin="SendButton" action='"Go for launch"' changes='Messages shown.state[1] → "Go for launch (sending)", Messages shown.isOptimistic false → true' />
<HubRow type="useState/Messages" changes='Messages[1] → "Go for launch"' />
<HubRow type="useOptimistic/Messages shown" origin="settled" changes='Messages shown.state[1] "Go for launch (sending)" → "Go for launch", Messages shown.isOptimistic true → false' />
</HubRows>

A confirmed value set after an `await` outside a transition arrives while the update is still pending, and is reported with the update on top of it, as React shows it, with no action: the message is on screen twice for a moment. [An agent finding it, step by step](/libraries/react/worked-session).

## React 19 only {#react-19}

`useActionState` and `useOptimistic` are React 19's. On React 16.8 to 18 the entry still loads, and calling them throws what calling React's missing hook throws: a `TypeError`, it is not a function. Every other hook of the entry works there.

<p class="next">Next <a href="/libraries/react/errors">Errors React catches</a></p>
