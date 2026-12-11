---
title: rocket-state/adapters/recoil reference
description: Every export of rocket-state/adapters/recoil - ReportRecoilState, useReportRecoilState and their types - with each prop and option, what it reports and when.
---

# `rocket-state/adapters/recoil`

```ts
import { ReportRecoilState, useReportRecoilState } from 'rocket-state/adapters/recoil';
import type {
  ReportRecoilStateOptions,
  ReportRecoilStateProps,
  RecoilNodeDescription,
  RecoilFamilyMember,
} from 'rocket-state/adapters/recoil';
```

Reports the atoms, and if asked the selectors, of a `<RecoilRoot>` to [the MCP server](/reference/mcp), each as a piece of state of its own under its key. It imports Recoil's own hooks and React (Recoil is an optional peer dependency of the package), and nothing of Rocket State's engine. The session it reports to is turned on with [`rocketStateMcp`](/reference/adapters#rocketstatemcp), or with the DevTools bridge in an app that has pods. Every event's source is `recoil`.

## `<ReportRecoilState />` {#reportrecoilstate}

```ts
import type { ReportRecoilStateProps } from 'rocket-state/adapters/recoil';

declare function ReportRecoilState(props: ReportRecoilStateProps): null;
```

```tsx
import React from 'react';
import { RecoilRoot } from 'recoil';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';

export function Root({ children }: { children: React.ReactNode }) {
  return (
    <RecoilRoot>
      {process.env.NODE_ENV !== 'production' && <ReportRecoilState selectors />}
      {children}
    </RecoilRoot>
  );
}
```

Renders nothing. Render it once inside each `<RecoilRoot>`; a tree bridged with `useRecoilBridgeAcrossReactRoots_UNSTABLE` shares its root's reporter.

| Prop | Type | Default | Description |
| :-- | :-- | :-- | :-- |
| `identify` | `(key, description) => string \| undefined` | the key | The label of a node, or `undefined` to leave it out. [`identify`](/libraries/recoil/labels#identify) |
| `selectors` | `boolean` | `false` | Reports each selector a component reads too, by the value Recoil already has for it. Read as the reporter mounts. [Selectors](/libraries/recoil/selectors) |

- **As it mounts**, it reports every atom that has been read; after that, at every transaction,
  every atom the transaction modified and every atom first read since the last one.
- **An atom that is loading** is reported as its promise (`{ "__type": "Promise" }`), then with its
  value, or its error, as it settles. An atom whose default is another atom or a selector is
  reported once it is set, and not when it is reset.
- **With `selectors`**, it renders again after every transaction and looks, once React has
  rendered, at the selectors downstream of what the transaction modified and at those not reported
  yet. One with a value for the current state is reported with it; one that is loading, as a
  promise; one nothing reads and that has no value for the current state ends its label, and is
  reported afresh once something reads it again. It never runs a selector.
- **Unmounting ends every label it reported.** The unmount and mount StrictMode makes as it first
  mounts are no ending.
- **Two roots** hold nodes of the same keys: the root that reports a key first has the label, the
  other reports it as `key#2` (the lowest number free), unless `identify` gives each root labels of
  its own.
- **Left out always**: the nodes Recoil makes for itself (an atom's fallback to its default,
  `__withFallback` and `__atomFamily/Default`; `waitForAll()` and the other `waitFor` helpers;
  `noWait()`; `constSelector()`; `errorSelector()`; recoil-relay's `__Wrapper`).
- **No `action` and no `origin`**: Recoil names neither for a change.
- **It watches the root from the moment it mounts**, session or not, so that a session that starts
  later is told at once what every node holds. It is built on Recoil's transaction observer, for
  which Recoil copies the root's state at every transaction: render it in development only.
- **Outside a `<RecoilRoot>`** it throws Recoil's own error, as any Recoil hook does there.

## `useReportRecoilState()` {#usereportrecoilstate}

```ts
import type { ReportRecoilStateOptions } from 'rocket-state/adapters/recoil';

declare function useReportRecoilState(options?: ReportRecoilStateOptions): void;
```

```tsx
import React from 'react';
import { useReportRecoilState } from 'rocket-state/adapters/recoil';

// Rendered inside <RecoilRoot>
export function App({ children }: { children: React.ReactNode }) {
  useReportRecoilState({ identify: (key) => `App ${key}` });
  return <main>{children}</main>;
}
```

`<ReportRecoilState />` as a hook, called in a component of the app inside the root. It takes `identify` and not `selectors`: reading the selectors renders the reporter again after every transaction, and as a hook that would render the component that calls it.

| Option | Type | Default | Description |
| :-- | :-- | :-- | :-- |
| `identify` | `(key, description) => string \| undefined` | the key | As the prop of the same name |

## Types {#types}

```ts
interface ReportRecoilStateOptions {
  identify?: ((key: string, description: RecoilNodeDescription) => string | undefined) | undefined;
}

interface ReportRecoilStateProps extends ReportRecoilStateOptions {
  selectors?: boolean | undefined;
}

interface RecoilNodeDescription {
  type: 'atom' | 'selector';
  /** `undefined` for an atom or a selector that is no member of a family. */
  family: RecoilFamilyMember | undefined;
}

interface RecoilFamilyMember {
  /** The `key` the family was made with: `todo`. */
  key: string;
  /** The parameter, as JSON reads it back from the member's key: `{ id: 3 }`. */
  parameter: unknown;
}
```

- **`identify`** is asked once per key, the first time the node is reported. One that throws
  leaves that key out.
- **`RecoilNodeDescription.family`** is read back from the key, which is all Recoil says of a node:
  an `atomFamily` member is `todo__{"id":3}`, a `selectorFamily` member
  `todoView__selectorFamily/{"id":3}/0`. An atom of the app's own whose key ends in `__` and JSON
  (`retry__2`) is described as a member too.
- **`RecoilFamilyMember.parameter`**: a `Date` is its ISO string, a `Map` an object, a `Set` an
  array. For a `selectorFamily` parameter that is not JSON (a function), the text Recoil wrote for
  it.
- Every prop and option takes `undefined`, under `exactOptionalPropertyTypes` too.

## What an event carries {#events}

| Field | For Recoil |
| :-- | :-- |
| `type` | `recoil/<label>`: `recoil/cart`, `recoil/cart#2` |
| `changes` | What changed in the node, path by path, worked out by the server |
| `ended` | The node's label ended: the reporter unmounted, or a selector nothing reads lost its value |
| `action`, `origin`, `error`, `changedInPlace` | Never: Recoil names no action or origin, and a selector that failed is its value, tagged `Error` |

What every adapter shares (the label's life, one label per thing, redaction, the tags of values): [What every adapter does](/reference/adapters#every-adapter).

<p class="next">Next <a href="/libraries/recoil/releases">Tested releases</a></p>
