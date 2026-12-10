---
title: Wait until something is true
description: Wait for a pod or a condition on pods to become truthy, then run once, as a Promise or with a callback.
---

# Wait until something is true

<p class="lede">Wait for a token, a loaded setting or any condition on your state, then carry on. It fires once and cleans up after itself.</p>

```ts
import { pod, liftoff } from 'rocket-state';

const session$ = pod({ token: null as string | null, ready: false });

async function callApi(): Promise<void> {
  const token = await liftoff(session$.token); // string: null is excluded from the type
  await fetch('/api/data', { headers: { Authorization: `Bearer ${token}` } });
}

callApi(); // waits
session$.token.set('abc'); // the request starts
```

## `liftoff()` {#liftoff}

```ts
liftoff(source) // Promise of the truthy value
liftoff(source, { identify }) // the same, with a DevTools label
liftoff(source, onReady) // calls onReady once; returns [cancel, land]
liftoff(source, onReady, { identify })
```

**Liftoff** waits until something is true, then runs once. `source` is a pod (any pod: a child pod, a computed pod, a read-only view) or a function that reads pods. `liftoff()` watches it until its value is **truthy**, fires exactly once, and stops watching.

### Promise form

Without a callback, `liftoff()` returns a Promise of the truthy value. The type excludes falsy values: on a `Pod<string | null>` it resolves to `string`, on a `Pod<boolean>` to `true`.

If the source is already truthy, the Promise resolves right away (on the next microtask, like any resolved Promise).

### Callback form

With a callback, `liftoff()` calls it once the source is truthy and returns a pair of functions, `[cancel, land]`. The callback is handed the truthy value the source came to:

```ts
const [cancel, land] = liftoff(
  // The source: waited on until it returns something truthy. Here, the token.
  () => session$.token.get(),
  // Called once, with that value: `token` is a string, never null
  (token) => console.log('Signed in with', token),
);

// Later, if the wait is no longer needed:
cancel();
```

Take only the first when that is all you need: `const [cancel] = liftoff(...)`.

When the source is a condition over several pods, the callback receives what the condition returned. `a && b` returns `b` once both are truthy, so this one also hands over the token:

```ts
liftoff(
  () => session$.ready.get() && session$.token.get(),
  (token) => console.log('Ready, with token', token),
);
```

The callback form is synchronous: if the source is already truthy, the callback runs before `liftoff()` returns. Calling `cancel` after the callback fired does nothing. Pods read inside the callback are not tracked.

### Land, to lift off again {#land}

A liftoff fires once. `land()` puts it back on the pad: it waits again, and fires once more the next time the source is truthy.

```ts
const [cancelGreeting, land] = liftoff(
  () => session$.token.get(),
  () => console.log('Welcome back'),
);

session$.token.set('abc'); // logs "Welcome back"
session$.token.set('def'); // nothing: it has fired

session$.token.set(null); // signed out
land(); // waiting again
session$.token.set('ghi'); // logs "Welcome back"
```

- **`land()` while the source is truthy fires at once.** It starts the wait over, and the wait is already over. Land when the condition has gone false, as above, or check it yourself first.
- **`land()` while it is still waiting does nothing**, so calling it twice in a row is one call. So is `cancel()` twice.
- **`land()` after `cancel()` waits again.** Cancelling stops the wait; it does not retire the liftoff.
- **It may be called from inside the callback**, to handle the next time too. If the source is still truthy there, the callback runs again at once, so make the callback change what the source reads first.

| | Promise form | Callback form |
| :-- | :-- | :-- |
| Returns | `Promise<Truthy<T>>` | `[cancel, land]` |
| Already truthy | Resolves on the next microtask | Calls back before `liftoff()` returns |
| Can be cancelled | No | Yes |
| Can fire again | No: call `liftoff()` again | Yes, after `land()` |
| Selector throws on its first run | The Promise rejects | `liftoff()` throws |

### Sources

```ts
const cart$ = pod({ items: [] as string[] });
const isCheckoutAllowed$ = pod(() => cart$.items.get().length > 0 && session$.ready.get());

await liftoff(session$.ready); // a child pod
await liftoff(isCheckoutAllowed$); // a computed pod
await liftoff(() => cart$.items.get().length > 0); // a selector
```

A selector is tracked like a [satellite](/learn/state/react-to-changes#satellite): it is evaluated again when a pod it read changes, and pods it stopped reading are dropped.

### Exactly once

`liftoff()` stops watching as soon as it fires. Later changes, including the value turning falsy and truthy again, do not fire it again, until you [land](#land) it:

```ts
const online$ = pod(false);

liftoff(online$, () => console.log('first time online'));
online$.set(true); // logs
online$.set(false);
online$.set(true); // nothing
```

### Waiting for loads

`liftoff()` pairs with the boolean pods other features expose:

```ts
import { liftoff, persist, pod } from 'rocket-state';
import { asyncPod } from 'rocket-state/async';

const user$ = asyncPod(async (id: string) => (await fetch(`/api/users/${id}`)).json(), {
  initialArgs: ['user-1'],
});
const settings$ = pod({ theme: 'dark' }, { persist: persist('settings') });

await liftoff(user$.isReady); // an asyncPod has loaded at least once
await liftoff(settings$.isHydrated); // a persisted pod has read its storage
```

See [Fetch data](/learn/async/fetch-data#asyncpod) and [`.isHydrated`](/learn/state/persist#ishydrated).

### Labels

With `{ identify: 'Wait for token' }` and the DevTools bridge enabled, `liftoff()` reports once, at the moment it fires, as a `liftoff/Wait for token` action with the value and the pods that changed to make it fire. While it is still waiting it reports nothing. See [Debug with Redux DevTools](/learn/practice/devtools#identify).

## Good to know

- **It waits for truthy, not for "defined".** A pod holding `0`, `''` or `false` keeps it waiting. Put the check in a selector when such a value counts as ready: `liftoff(() => count$.get() !== undefined)`.
- **A Promise that never resolves keeps its subscription.** When you may need to stop waiting (a component that unmounts, a timeout), use the callback form and keep its `cancel`: `const [cancel] = liftoff(source, onReady); setTimeout(cancel, 5000);`.
- **If the selector throws on its first evaluation,** nothing stays subscribed and the callback never fires.
- **`restorePods()` does not cancel a waiting `liftoff()`.** It resets values only.

<p class="next">Next <a href="/learn/state/launch-pods">Update many things, react once</a></p>
