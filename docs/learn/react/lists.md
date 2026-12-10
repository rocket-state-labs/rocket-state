---
title: Render long lists
description: Render one row per item so that a change to one item re-renders one row, and nothing else.
---

# Render long lists

<p class="lede">Render a list where editing one item re-renders one row. The list container and the component around it stay still, which matters more the longer the list is.</p>

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { Satellite } from 'rocket-state/react';

const feed$ = pod({
  messages: [
    { id: 1, text: 'Launch sequence initiated' },
    { id: 2, text: 'Boosters nominal' },
  ],
});

export function MessageList() {
  return (
    <ul>
      <Satellite.Each pod={feed$.messages} keyExtractor={(message) => message.id}>
        {(message$) => (
          <li>
            <Satellite>{message$.text}</Satellite>
          </li>
        )}
      </Satellite.Each>
    </ul>
  );
}

// Only the <Satellite> showing the first message's text updates
feed$.messages[0].text.set('Liftoff');
```

The same shape, running. Change one cell and one cell renders; add a row and one row does:

<LiveStage chapter="lists" />

A list has one subscription, not one per row. [The list benchmarks](/why/speed) show what that buys.

## `<Satellite.Each>` {#satellite-each}

```tsx
<Satellite.Each pod={list$} keyExtractor={(item, index) => key}>
  {(item$) => row}
</Satellite.Each>
```

`<Satellite.Each>` renders one row per item of a list pod. A **pod** is a reactive value, and every item of a list pod is a pod of its own. The row function receives that item **pod**, not the raw value, so each row subscribes to exactly what it shows.

- A row re-renders when a pod its function reads **directly** with `.get()` changes.
- Reads inside a nested `<Satellite>` belong to that leaf instead. That is what keeps updates small: in the example above, editing a message's text re-renders one text node, not even its `<li>`.
- Row functions run only during React's render. A row whose item was removed is unmounted without its function being called again, so a row never renders a missing item. (A component inside a row that reads pods itself has [one exception on React 16.8 and 17](/reference/caveats#row-component-old-react).)
- Like `<Satellite>`, it adds no wrapper element. Put it inside your own `<ul>`, `<tbody>` or `<View>`.
- A list pod holding `null` or `undefined` renders nothing until it holds an array.
- An empty slot of a list (a page of results that has partly arrived, `new Array(20)`) is no item: it has no row, and neither the row function nor `keyExtractor` is called for it, as `map()` skips it. A row's `index` is its item's position in the list. An item that is `undefined` is an item, and has a row.
- A read-only list (from `.readonly()` or a [reducer pod](/learn/actions/reducers#reducerpod)) hands its rows read-only item pods.
- A [computed list](#computed-lists), such as a filtered one, works the same way.
- A pod of a `Map` or a `Set` gets one row per entry, given the entry's pod and its key, once the app calls `enableMapsAndSets()` from `rocket-state/collections/react`. See [A row per entry](/learn/state/maps-and-sets#satellite-each).

### The `index` argument

The row function gets the index only if it declares a second parameter:

| Row function | `index` it receives | Re-renders when earlier rows are added or removed |
| :-- | :-- | :-- |
| `(item$) => ...` | `-1` | Never: its position is not part of its output |
| `(item$, index) => ...` | The real index | Whenever its index changes |

Declare `index` only when the row displays it: a row that never asked for its position has no reason to render when it shifts.

The check is the number of parameters the function declares. A default value hides one from that count, so `(item$, index = 0)` is handed `-1`.

### Hooks in a row

The row function is not a component, so it cannot call hooks. Render a component from it instead:

```tsx
import React from 'react';
import type { Pod } from 'rocket-state';
import { Satellite, usePodValue } from 'rocket-state/react';

interface Todo {
  id: number;
  title: string;
  done: boolean;
}

function TodoRow({ todo$ }: { todo$: Pod<Todo> }) {
  const done = usePodValue(todo$.done);
  return (
    <li className={done ? 'done' : ''} onClick={() => todo$.done.set(!done)}>
      <Satellite>{todo$.title}</Satellite>
    </li>
  );
}

export function TodoList({ todos$ }: { todos$: Pod<Todo[]> }) {
  return (
    <ul>
      <Satellite.Each pod={todos$} keyExtractor={(todo) => todo.id}>
        {(todo$) => <TodoRow todo$={todo$} />}
      </Satellite.Each>
    </ul>
  );
}
```

## `keyExtractor` {#keyextractor}

`<Satellite.Each>` keys its rows in one of two ways. Choose by what a row holds:

| Your rows | Choose | What you get |
| :-- | :-- | :-- |
| Keep something of their own: an open flag in `useState`, an input being typed into, focus, an animation | `keyExtractor` | A row, its DOM node and its state travel with the item through a sort |
| Are drawn from their item pod and nothing else | No `keyExtractor` | A sort or a new page renders only the rows whose content changed |

Either way, item pods [follow their items](/learn/state/lists#remove) when the list changes length, so **removing or inserting an item re-renders none of the rows that stay** (a row function that declares `index` renders the rows whose index changed). A launch that does both is the same: a feed capped at a hundred rows that drops its oldest and pushes its newest in one `launchPods()` renders one row.

### With `keyExtractor`: a row follows its item

Each row is keyed by `keyExtractor(item, index)`. When the list is reordered, React moves the existing row along with its item.

- The list looks at its rows when the list or one of its direct items is replaced: `.push()`, `.remove()`, a reorder, `list$[3].set(newItem)`. Rows whose key, item pod and index are unchanged are skipped.
- A change **inside** an item (`list$[3].text.set('...')`) is that row's business alone.

### Without `keyExtractor`: a row follows its item's pod

- The list looks at its rows **only when the number of rows changes**.
- **A same-length change** (a swap, a sort, one item replaced, a new page) updates the affected rows **in place**. Swapping items 1 and 998 of a thousand renders two rows.
- In a list of primitives the pods stay at their positions, so after a removal the content shifts up through the rows and the last row goes.

Recycling is why a sort costs only the rows whose content changed. In exchange, after a sort a row shows another item, so anything the row component keeps in `useState` stays with the position: keep per-item state in the item, or pass `keyExtractor`.

| | With `keyExtractor` | Without `keyExtractor` |
| :-- | :-- | :-- |
| A row belongs to | Its item | Its item's pod (which moves on a resize and stays put on a reorder) |
| Swap two items | Two rows move | Two rows update in place |
| Remove one item | No row that stays re-renders | No row that stays re-renders |
| State inside a row component, across a sort | Stays with the item | Stays with the position |

::: details One write that swaps a list for another of the same length
`feed$.set((rows) => [...rows.slice(1), newest])` hands over a list as long as the old one, which is matched by position, as a sort or a new page is: every row then shows another item. For a capped feed, write the removal and the addition as two writes in one launch (`feed$.remove(...)`, then `feed$.push(newest)`), and one row renders.
:::

## An empty list, a filtered list, a very long list {#more-lists}

### Nothing to show {#empty}

`<Satellite.Each>` renders nothing for an empty list. The placeholder is a leaf of its own that reads the list's [`.length`](/learn/state/lists#length), so it appears and disappears without the list's component rendering:

```tsx
import React from 'react';
import type { Pod } from 'rocket-state';
import { Satellite } from 'rocket-state/react';

interface Message {
  id: number;
  text: string;
}

export function Inbox({ messages$ }: { messages$: Pod<Message[]> }) {
  return (
    <section>
      <Satellite>{() => (messages$.length.get() === 0 ? <p>No messages yet.</p> : null)}</Satellite>
      <ul>
        <Satellite.Each pod={messages$} keyExtractor={(message) => message.id}>
          {(message$) => (
            <li>
              <Satellite>{message$.text}</Satellite>
            </li>
          )}
        </Satellite.Each>
      </ul>
    </section>
  );
}
```

### A filtered or sorted view {#computed-lists}

Give `<Satellite.Each>` a [computed list](/learn/state/derive#lists) and it behaves as a written one does: rows come and go as the list is worked out again, and a row renders again only when its item is another object. The filter runs once per change, however many components show the result.

A row's pod can be handed on, to an editor beside the list for instance. It goes on following its item for as long as something reads it, also after the list itself has been hidden.

```tsx
import React from 'react';
import { pod } from 'rocket-state';
import { Satellite } from 'rocket-state/react';

const tasks$ = pod([
  { id: 1, title: 'Fuel the booster', done: true },
  { id: 2, title: 'Check the weather', done: false },
]);
const openTasks$ = pod(() => tasks$.get().filter((task) => !task.done));

export function OpenTasks() {
  return (
    <ul>
      <Satellite.Each pod={openTasks$} keyExtractor={(task) => task.id}>
        {(task$) => (
          <li>
            <Satellite>{task$.title}</Satellite>
          </li>
        )}
      </Satellite.Each>
    </ul>
  );
}
```

### Tens of thousands of rows {#virtualization}

`<Satellite.Each>` renders every row. For a list too long to put in the DOM at all, keep your virtualizer and give each visible row its item pod: the component reads only the list's length, and every cell is still a leaf.

```tsx
import React from 'react';
import type { Pod } from 'rocket-state';
import { Satellite, usePodValue } from 'rocket-state/react';

interface LogLine {
  id: number;
  text: string;
}

// Your virtualizer: which positions are on screen, of this many
declare function useVisiblePositions(count: number): number[];

export function LogView({ lines$ }: { lines$: Pod<LogLine[]> }) {
  const count = usePodValue(lines$.length); // renders when lines come or go, not when one changes
  const positions = useVisiblePositions(count);
  return (
    <ul>
      {positions.map((position) => (
        <li key={position}>
          <Satellite>{lines$[position].text}</Satellite>
        </li>
      ))}
    </ul>
  );
}
```

## Good to know

- No hooks inside a row function. Render a component from it, as `TodoRow` above.
- Declaring `index` makes rows re-render whenever their position shifts. Leave it out unless the row shows it.
- The row function is usually an inline arrow, so it is new each time the parent renders. When the parent re-renders for its own reasons, every row re-renders too, which is how rows see new values of props they close over. Pod changes never cause this, because they never re-render the parent.
- Reading `list$[0].get()` in a selector or satellite is a positional read: it also depends on the list's [length](/learn/state/lists#length). A row's `item$` follows its item instead.

<p class="next">Next <a href="/learn/react/local-state">State owned by one component</a></p>
