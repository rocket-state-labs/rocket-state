---
title: React Native and Expo
description: Use Rocket State in React Native and Expo, persist pods with AsyncStorage or MMKV, and wait for stored values to load.
---

# React Native and Expo

<p class="lede">Rocket State runs unchanged on React Native and Expo. Install it, import it, persist state with the storage you already use, and let your coding agent read the app's state while it drives the simulator.</p>

**Checked on every change to the library.** The packed package is installed into an Expo app, bundled by Metro for iOS and for Android, and both bundles are compiled by Hermes; the app's own engine checks run, and on request the app is run in the iOS Simulator, where it reports its own results back.

```sh
npx expo install rocket-state
# or: npm install rocket-state
```

```tsx
import React from 'react';
import { Text, View } from 'react-native';
import { pod } from 'rocket-state';
import { Satellite } from 'rocket-state/react';

const timer$ = pod({ seconds: 0 });
setInterval(() => timer$.seconds.set((seconds) => seconds + 1), 1000);

export function TimerCard() {
  // TimerCard renders once. Only the number re-renders, every second.
  return (
    <View>
      <Text>
        Elapsed: <Satellite>{timer$.seconds}</Satellite> s
      </Text>
    </View>
  );
}
```

Nothing special is needed:

- No module touches `window`, `document` or `localStorage` when it is imported.
- Metro resolves every entry point (`rocket-state/react`, `rocket-state/async`, ...) through the package's `exports` map.
- The React bindings use only public React APIs, and the package has no dependency to link or to keep in step.

## Leaf rendering inside `<Text>`

`<Satellite>` adds no wrapper element, so it can sit inside a React Native `<Text>` and update just that piece of text, as in the timer above. It must render something `<Text>` accepts: a string or number pod, not an object.

## Lists {#lists}

[`<Satellite.Each>`](/learn/react/lists#satellite-each) works inside a `<ScrollView>` or any `<View>`, and renders one row for a change to one item.

A `FlatList` manages its own rows, so it wants the array: `data={usePodValue(list$)}`. The component that holds the list then renders on every change to it, which is what `FlatList` needs to hear of one. What stays small is the rows: a write copies only the path it changes, so every untouched item is the same object as before, and a memoized row (`React.memo`) is skipped for it. Inside `renderItem`, `<Satellite>` leaves work as anywhere else.

## Persist with AsyncStorage

`@react-native-async-storage/async-storage` already matches Rocket State's `StorageAdapter` interface. Pass it as the `storage` of [`persist()`](/learn/state/persist#persist):

```ts
// state/settings.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { persist, pod } from 'rocket-state';

export const settings$ = pod(
  { theme: 'dark' as 'dark' | 'light', haptics: true },
  { identify: 'Settings', persist: persist({ key: 'settings', storage: AsyncStorage }) },
);
```

AsyncStorage reads are asynchronous. The pod starts with its initial value and the stored value arrives a moment later. Every change after that is written back.

## Persist with MMKV

`react-native-mmkv` reads synchronously but uses different method names, so wrap it in a small adapter. Adjust the calls to the MMKV version you use:

```ts
// state/mmkvStorage.ts
import { MMKV } from 'react-native-mmkv';
import type { StorageAdapter } from 'rocket-state';

const mmkv = new MMKV();

export const mmkvStorage: StorageAdapter = {
  getItem: (key) => mmkv.getString(key),
  setItem: (key, value) => mmkv.set(key, value),
  removeItem: (key) => mmkv.delete(key),
};
```

```ts
import { persist, pod } from 'rocket-state';
import { mmkvStorage } from './mmkvStorage';

export const onboarding$ = pod(
  { completed: false },
  { persist: persist({ key: 'onboarding', storage: mmkvStorage }) },
);
```

Because MMKV reads synchronously, the stored value is loaded before `pod()` returns and there is no loading state to handle.

## Wait for the stored value

A persisted pod has [`.isHydrated`](/learn/state/persist#ishydrated), a read-only boolean pod. With AsyncStorage it is `false` until the stored value has been read. With MMKV it is `true` at once.

<PersistDiagram storage="async" />

Use it to avoid showing the initial value for a moment and then jumping to the stored one:

```tsx
import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Satellite, usePodValue } from 'rocket-state/react';
import { settings$ } from './state/settings';

export function SettingsScreen() {
  const isHydrated = usePodValue(settings$.isHydrated);
  if (!isHydrated) {
    return <ActivityIndicator />;
  }
  return (
    <View>
      <Text>
        Theme: <Satellite>{settings$.theme}</Satellite>
      </Text>
    </View>
  );
}
```

Outside React, wait with [`liftoff()`](/learn/state/liftoff#liftoff). **Liftoff** waits until something is true, then runs once:

```ts
import { liftoff } from 'rocket-state';
import { settings$ } from './state/settings';

await liftoff(settings$.isHydrated);
```

## Let your agent see the app {#agent}

A phone has no Redux DevTools extension, and needs none. With `mcp`, the app reports to `npx rocket-state mcp` on your computer, and a coding agent reads every change, with the origin you give it and what it woke, while it drives the simulator:

<<< @/../recipes/apps/react-native/src/devtools.ts#snippet{ts}

Where the server is, seen from the app:

| The app runs on | `host` | Start the server with |
| :-- | :-- | :-- |
| The iOS Simulator | `127.0.0.1` (the default): it shares your computer's network | `npx rocket-state mcp` |
| The Android emulator | `10.0.2.2`, the emulator's name for your computer | `npx rocket-state mcp` |
| A phone on your Wi-Fi | Your computer's address on that network | `npx rocket-state mcp --host 0.0.0.0` |

[Run the server, connect your agent](/agent/connect) has the rest: giving your agent the server, and what it can ask. Redux DevTools itself is reached only where your debugging setup provides a `__REDUX_DEVTOOLS_EXTENSION__` global; without one, `enable()` with no `mcp` does nothing.

## Good to know

- **Saving starts once the stored value has loaded.** With AsyncStorage that takes a moment; a stored field then wins over one written meanwhile. Wait for `.isHydrated` before writing to such a pod.
- A persisted pod is saved whole, as JSON, once per launch that changes it. Keep large values that change often in a pod of their own, or out of storage.
- **Engines.** Hermes is what every release is compiled with. The library asks the engine for `Proxy` and nothing newer; where `WeakRef` or `FinalizationRegistry` is missing, the `restorePods()` registry holds its pods strongly and works the same.

**A whole app to copy from:** [the React Native recipe](/recipes/apps#react-native).

<p class="next">Next <a href="/learn/async/fetch-data">Fetch data</a></p>
