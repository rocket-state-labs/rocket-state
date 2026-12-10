---
title: Name where a change came from
description: Pass origin() with a write, and Redux DevTools and your coding agent show which button, route or job made it.
---

# Name where a change came from

<p class="lede">A label says what changed. An origin says who changed it: pass one with a write, and every tool that watches your state shows the button, the route or the job it came from.</p>

```ts
import { origin, pod } from 'rocket-state';

const cart$ = pod({ items: ['rocket'] }, { identify: 'Cart' });

cart$.items.push('fuel', origin('CheckoutButton'));
// Redux DevTools:  pod/Cart [origin] CheckoutButton
// Your agent:      { "type": "pod/Cart", "origin": "CheckoutButton", "changed": ["Cart.items[1]"] }
```

The last line of the editor below is a write with an origin. Run it: under the panel is what Redux DevTools and your agent receive.

<LiveStage chapter="why" />

## `origin()` {#origin}

```ts
origin(name)
```

[`identify`](/learn/practice/devtools#identify) names a thing, once, where it is created. `origin()` names the place a change was made from, each time one is made. Pass it as the **last argument** of the write.

Every way of changing state accepts it:

| Write | With an origin |
| :-- | :-- |
| `.set()` on a pod or a child pod | `cart$.coupon.set('LAUNCH', origin('CouponField'))` |
| `.push()` | `cart$.items.push('fuel', 'helmet', origin('CheckoutButton'))` |
| `.remove()` | `cart$.items.remove((item) => item === 'fuel', origin('RemoveButton'))` |
| `.restore()`, `.reset()`, `.hydrate()` | `cart$.reset(origin('ClearCart'))` |
| `.dispatch()` | `counter$.dispatch((type) => ({ type: type.increment }), origin('Toolbar'))` |
| `.fetch()`, `.refetch()`, `.cancel()` | `posts$.fetch('ada', 2, origin('RefreshButton'))` |
| `restorePods()` | `restorePods(origin('Logout'))`, or after the options |
| `launchPods()` | `launchPods(work, origin('Checkout'))` |

[`broadcast()`](/learn/practice/devtools#broadcast), which reports an event that changes no state, takes one the same way: `broadcast('checkout started', { cartId }, origin('CheckoutButton'))`.

`.push()` and `.fetch()` take any number of arguments. The origin is never mistaken for an item or a fetcher argument, because `origin()` returns a value of its own kind and not a plain object.

## One origin for a group of writes {#launch}

`launchPods(work, origin(name))` gives its origin to every write made inside it. A write inside that passes its own keeps its own.

```ts
import { launchPods, origin } from 'rocket-state';

launchPods(() => {
  cart$.items.push('fuel');
  total$.set(2);
  coupon$.set('', origin('CouponExpired'));
}, origin('Checkout'));
// pod/Cart [origin] Checkout
// pod/Total [origin] Checkout
// pod/Coupon [origin] CouponExpired
```

## Writes made by a reaction name themselves {#reactions}

A write made inside a labelled satellite needs no `origin()`. The satellite is its origin:

```ts
satellite(() => total$.set(cart$.items.get().length * price$.get()), {
  identify: 'Recalculate total',
});
// pod/Total [origin] satellite/Recalculate total
```

| The write is made in | Shown as |
| :-- | :-- |
| `satellite(..., { identify })` | `[origin] satellite/<name>` |
| `useSatellite(..., { identify })` | `[origin] useSatellite/<name>` |
| A `.onChange()` listener with `identify` | `[origin] onChange/<name>` |
| A `liftoff()` callback with `identify` | `[origin] liftoff/<name>` |

An `origin()` you pass to a write always wins over the automatic one. A reaction without a label names nothing itself: what it writes during a first run inside `launchPods(work, origin(name))` is that launch's, and a labelled one is named itself there too.

## Requests {#requests}

The origin given to `.fetch()` or `.refetch()` is shown on every report of that request, however much later the response arrives. A `cancelled` report shows the origin given to `.cancel()`.

```ts
void posts$.fetch('ada', 2, origin('RefreshButton'));
// asyncPod/Posts [origin] RefreshButton   { status: 'loading', args: ['ada', 2] }
// asyncPod/Posts [origin] RefreshButton   { status: 'success', args: ['ada', 2] }
```

## Good to know

- **An origin describes a write, not a reaction.** A satellite or component woken by `cart$.items.push('fuel', origin('CheckoutButton'))` is not given that origin; its own report says what triggered it.
- **It covers synchronous code.** In `launchPods(work, origin('Checkout'))`, a write that `work` makes after an `await` is outside the launch and carries no origin. Pass one to that write.
- **It is shown only for labelled state.** A pod without `identify` is never reported, so an origin given to it does nothing.
- **It costs nothing when DevTools is off.** The name is stored and never read.
- **`origin` is also a global in browsers** (`window.origin`, a string). If you forget the import, TypeScript says "Type 'String' has no call signatures" and not "Cannot find name": add `import { origin } from 'rocket-state'`.

<p class="next">Next <a href="/learn/state/hold-a-value">Hold a value</a></p>
