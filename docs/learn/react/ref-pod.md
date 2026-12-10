---
title: Remember a value without re-rendering
description: Keep the latest callback, a timer, a measurement or a draft in a pod that code reads when it needs it, and that nothing re-renders or re-runs for.
---

# Remember a value without re-rendering

<p class="lede">Some values are for your code, not for the screen: the latest callback, a timer, a scroll position, a draft that is only read on submit. Keep one in a ref pod. You write it like any pod and read it with <code>.peek()</code>, and no component renders again and no satellite runs again when it changes.</p>

```tsx
import React from 'react';
import { useRefPod } from 'rocket-state/react';

export function FeedbackForm({ onSend }: { onSend: (subject: string, message: string) => void }) {
  const draft$ = useRefPod({ subject: '', message: '' });

  // FeedbackForm renders once. Typing writes the draft and renders nothing.
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSend(draft$.subject.peek(), draft$.message.peek());
        draft$.reset();
        event.currentTarget.reset();
      }}
    >
      <input defaultValue={draft$.subject.peek()} onChange={(event) => draft$.subject.set(event.target.value)} />
      <textarea defaultValue={draft$.message.peek()} onChange={(event) => draft$.message.set(event.target.value)} />
      <button>Send</button>
    </form>
  );
}
```

A **pod** is a reactive value. A **ref pod** is a pod without `.get()`, the one read that subscribes. Nothing can follow it, so a write to it wakes no reader: it is the `useRef` of pods, with everything else a pod has.

## `useRefPod()` {#userefpod}

```ts
useRefPod(initialValue)
useRefPod(initialValue, shouldUpdate)
useRefPod(initialValue, { shouldUpdate, identify, persist })
```

`useRefPod()` returns a ref pod that belongs to this component instance.

- **Created once per instance.** It is made on the first render, and later renders return the same pod and ignore their arguments, as [`usePod()`](/learn/react/local-state#usepod) does.
- **Read with `.peek()`, anywhere.** In the body of the component, in an event handler, in an effect, in a satellite. There is no `.get()`: not in the types, and `undefined` when the code runs, on the pod and on every child pod.
- **Written like any pod.** `.set()`, a child pod for each key to any depth (`draft$.message.set(text)`), `.push()` and `.remove()` on a list, `.reset()`, `.snapshot()` and `.restore()`. A write makes new objects, as on every pod, so a value read earlier never changes under you.
- **Heard when you ask.** `ref$.onChange(listener)` is called after each change, once per [launch](/learn/state/launch-pods#launchpods) (a batch: many updates, one reaction). A listener is something you attach on purpose; a read never attaches one for you.
- **A function is the value it holds.** `useRefPod(onSave)` keeps the function. It never becomes a computed pod.
- **Owned by the component.** A bare `restorePods()` leaves it out; `ref$.reset()` and `restorePods({ only: [ref$] })` reset it. With `identify`, your [coding agent](/learn/practice/mcp#mcp-option) and [Redux DevTools](/learn/practice/devtools#identify) see its changes as `useRefPod/<identify>` while the component is on screen.

### Beside `useRef` {#beside-useref}

| | `useRef(value)` | `useRefPod(value)` |
| :-- | :-- | :-- |
| Read | `ref.current` | `ref$.peek()` |
| Write | `ref.current = next` | `ref$.set(next)` |
| Write one field | `ref.current.title = next`, which changes the object in place | `ref$.title.set(next)`, which makes a new object and leaves the old one as it was |
| Renders again after a write | No | No |
| Hear a change | No | `ref$.onChange(listener)` |
| Keep across reloads | No | `{ persist: persist('key') }` |
| Seen by your coding agent and Redux DevTools | No | With `{ identify }` |
| Back to its first value | By hand | `ref$.reset()` |
| Outside a component | No | [`refPod()`](#refpod) |

A note that survives a reload, which your coding agent sees as `useRefPod/Note` on every change, and which still renders nothing as you type:

```tsx
import React from 'react';
import { persist } from 'rocket-state';
import { useRefPod } from 'rocket-state/react';

export function NoteEditor() {
  const note$ = useRefPod('', { persist: persist('note'), identify: 'Note' });
  return <textarea defaultValue={note$.peek()} onChange={(event) => note$.set(event.target.value)} />;
}
```

A whole autosaved draft, with the save status on screen, is a [recipe](/recipes/state#autosave-draft).

### The latest callback {#callback}

A timer or a listener set up once should call the function from the latest render, not the one it was set up with. Both versions keep the interval running while the parent passes a new `onTick` on every render:

<CodeCompare left="useRef" right="useRefPod" stack>
<template #left>

```tsx
import React, { useEffect, useRef } from 'react';

export function Ticker({ onTick }: { onTick: () => void }) {
  const onTickRef = useRef(onTick);
  useEffect(() => {
    onTickRef.current = onTick;
  });
  useEffect(() => {
    const timer = setInterval(() => onTickRef.current(), 1000);
    return () => clearInterval(timer);
  }, []);
  return null;
}
```

</template>
<template #right>

```tsx
import React, { useEffect } from 'react';
import { useRefPod } from 'rocket-state/react';

export function Ticker({ onTick }: { onTick: () => void }) {
  const onTick$ = useRefPod(onTick);
  useEffect(() => {
    onTick$.set(() => onTick);
  });
  useEffect(() => {
    const timer = setInterval(() => onTick$.peek()(), 1000);
    return () => clearInterval(timer);
  }, [onTick$]);
  return null;
}
```

</template>
</CodeCompare>

**A function given to `.set()` is an updater**, on a ref pod as on every pod: `.set()` calls it with the value held before and stores what it returns. So a callback is stored by returning it from one, `onTick$.set(() => onTick)`. Written `onTick$.set(onTick)`, the line compiles, calls `onTick` with the callback held before, and stores what `onTick` returns.

The new callback is written in an effect, as `ref.current` would be: a render that React throws away never reaches it.

## `refPod()` {#refpod}

```ts
refPod(initialValue)
refPod(initialValue, shouldUpdate)
refPod(initialValue, { shouldUpdate, identify, persist, restorable })
```

The same pod, created in a module: a value the whole app shares and no reader should follow. A satellite reads it and is never run again by it:

```ts
import { pod, refPod, satellite } from 'rocket-state';

const query$ = pod('');
const accessToken$ = refPod('', { identify: 'AccessToken' });

satellite(() => {
  const query = query$.get(); // a new query runs the search again
  if (query === '') return;
  void fetch(`/api/search?q=${encodeURIComponent(query)}`, {
    headers: { authorization: `Bearer ${accessToken$.peek()}` }, // a new token does not
  });
});

accessToken$.set('token-2'); // nothing runs
query$.set('mars'); // the search runs, with token-2
```

With a plain pod, that `.peek()` is a rule someone has to remember: one `.get()` written there by mistake, and every token refresh sends the search again. A ref pod has no `.get()` to write. `accessToken$.get()` does not compile, and in plain JavaScript `accessToken$.get` is `undefined`.

`refPod()` takes the options of [`pod()`](/learn/state/hold-a-value#pod): `shouldUpdate`, `identify` (reported as `refPod/<identify>`), `persist` and `restorable`. A bare `restorePods()` resets it with every other pod. A persisted ref pod has [`isHydrated`](/learn/state/persist#ishydrated), and that one is an ordinary read-only pod: `liftoff(settings$.isHydrated)` waits for it.

## A ref pod or a pod {#which}

| The value | Use |
| :-- | :-- |
| Is shown, or something follows it: a derived value, a satellite, [`liftoff()`](/learn/state/liftoff#liftoff) | A pod, read with [`.peek()`](/learn/state/hold-a-value#peek) where one reader must not follow it |
| Is only looked up by code when it needs it | A ref pod |

The types keep the promise. `usePodValue()`, `<Satellite>`, `<Satellite.Each>` and `liftoff()` each follow what they read, so none of them takes a ref pod. `restorePods()` takes one, in `only` and in `except`.

Changing your mind later is one word. A ref pod that becomes a pod (`refPod` to `pod`, `useRefPod` to `usePod`) keeps working where it was read with `.peek()`, unless it holds a function, which `pod()` takes for a computed pod. A pod that becomes a ref pod is refused by the compiler at every `.get()`, which lists the readers that followed it.

## Good to know

- **A hook reads its arguments once.** `useRefPod(props.value)` keeps the first value, as `useRef` does. Write later values with `.set()`.
- **Write it in an event handler or an effect, not while rendering**, as you would `ref.current`: a render that React throws away would leave its value behind.
- **Store a callback through an updater:** `onSave$.set(() => onSave)`, never `onSave$.set(onSave)`. See [The latest callback](#callback).
- **Never mutate what `.peek()` returns.** Changing `ref.current.title` is how a `useRef` is used; changing `draft$.peek().title` changes the stored value and tells no listener. Write through the pod: `draft$.title.set(next)`.
- **A render that read it keeps what it read.** A component that rendered `draft$.message.peek()` shows that text until it renders again for another reason. A value that belongs on screen belongs in a pod.
- **`get` is still a reserved name.** A field called `get` has no child pod on a ref pod either: read it from the value, `ref$.peek().get`.

<p class="next">Next <a href="/learn/react/use-satellite">Side effects in a component</a></p>
