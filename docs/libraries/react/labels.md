---
title: Labels, instances and endings of React's hooks
description: How the MCP server shows a labelled hook in several mounted components, a label that changes, a component that unmounts, a custom hook used in many places, and a label another library reports under.
---

# Labels, instances and endings

<p class="lede">A label is the name the agent asks for, and it always shows a component that is mounted. The instances of one component are numbered for you; a component that unmounts says so; a custom hook takes its label from the component that calls it.</p>

## Several instances of one component {#numbered}

A label belongs to the hook of one mounted component. When the same label is given in several mounted components at once (a `Row` in a list), each is reported apart: the first to mount under the label takes it, the next is `Row#2`, then `#3`, the lowest number free. A list of two rows, each with `useState(false, { identify: 'Row' })`, and a click on the second:

<HubResult tool="get_state" open="state" result='{"cursor":"17540404817-17540404816002","state":{"Row":false,"Row#2":false}}'>
<template #Row>The first row to mount.</template>
<template #Row-2>The second, numbered: both live at once, and neither overwrites the other.</template>
</HubResult>

<HubRows tool="wait_for_event" call='detail: "changes"'>
<HubRow type="useState/Row#2" origin="Row" changes="Row#2 false → true" />
</HubRows>

- **The bare label is free again once its holder unmounts**, and the next component mounted under it takes it. A component keeps the number it was given for as long as it is mounted, StrictMode's remount included.
- **Nothing warns**: nothing is overwritten.
- **A label of their own reads better.** The agent then asks for the row it means, and a row keeps its name whatever mounts before it:

```tsx
import React from 'react';
import { useState } from 'rocket-state/adapters/react';

function Row({ id, name }: { id: string; name: string }) {
  const [isOpen, setOpen] = useState(false, { identify: `Row ${id}` });
  return <button onClick={() => setOpen((open) => !open)}>{isOpen ? `${name} (open)` : name}</button>;
}

export function Rows({ rows }: { rows: Array<{ id: string; name: string }> }) {
  return (
    <>
      {rows.map((row) => (
        <Row key={row.id} id={row.id} name={row.name} />
      ))}
    </>
  );
}
```

## A component that unmounts {#ending}

Unmounting ends the label: the server is told, takes it out of the state, and lists the ending as an event. The first of the two rows removed, then a new one added:

<HubRows tool="list_events" call='detail: "changes"'>
<HubRow type="useState/Row" flag="ended" />
<HubRow type="useState/Row" changes="Row → false" />
</HubRows>

The row left on screen keeps `Row#2`, and the new one takes the free `Row`. `status` says when a label ended, until it is live again:

<HubResult tool="status" open="labels.0" result='{"running":true,"url":"http://127.0.0.1:52844","appsReportTo":"http://127.0.0.1:52844/events","connected":true,"app":"Orbit Supply","sessionStarted":"2026-12-11T18:38:25.437Z","lastReportReceived":"2026-12-11T18:38:25.578Z","cursor":"17540404817-17540404816004","eventsHeld":4,"eventLimit":100,"eventsDroppedOverLimit":0,"eventsNeverReceived":0,"unchangedReportsNotStored":0,"errorEvents":0,"labels":[{"label":"Row","source":"useState","events":2,"msSinceLastChange":133,"ended":"at event 17540404816004: its report was stopped, and get_state no longer shows it"},{"label":"Row#2","source":"useState","events":2,"msSinceLastChange":238}],"labelledPods":["Row#2"]}'>
<template #ended>Since which event, and why the label is gone from the state.</template>
</HubResult>

- **It ends once the turn is over**, unless React sets the hook's effect up again by then: StrictMode's remount sends no ending.
- **A hook that unmounts in the commit another mounts under its label** ends at once, so that the new one takes the bare label rather than a number. (React 16 cleans up and sets up one component after another: there, a label two components swap in one commit is numbered.)
- **A hidden `<Activity>`** ends the label too, and keeps the state: [A hidden Activity](/libraries/react/lifecycle#activity).

A `key` that changes remounts the component: its label ends, then starts again with the first state, and no action. The agent reads a reset that no call made:

<HubRows tool="list_events" call='detail: "changes"' caption="The same row given another key.">
<HubRow type="useState/Row 4" flag="ended" />
<HubRow type="useState/Row 4" changes="Row 4 → true" />
</HubRows>

## A label that changes {#label-change}

A label worked out from props (`` `Row ${id}` ``) may change while the component stays mounted. The new label connects with the value the component holds then, and the old one ends:

<HubRows tool="list_events" call='detail: "changes"' caption="A row whose id changed from 3 to 4: the new label first, the old one's end after the commit's turn.">
<HubRow type="useState/Row 4" changes="Row 4 → true" />
<HubRow type="useState/Row 3" flag="ended" />
</HubRows>

## A custom hook used in many places {#custom-hooks}

A custom hook takes the label from the component that calls it, as one more argument of its own, and hands it on. `ReportedHookOptions` is the type:

```tsx
import React from 'react';
import { useReducer, type ReportedHookOptions } from 'rocket-state/adapters/react';

type ToggleAction = { type: 'toggled' } | { type: 'reset' };

function toggleReducer(isOn: boolean, action: ToggleAction): boolean {
  return action.type === 'toggled' ? !isOn : false;
}

// Called with a label in the components the agent should read, and without one elsewhere
export function useToggle(options?: ReportedHookOptions) {
  const [isOn, dispatch] = useReducer(toggleReducer, false, options);
  return { isOn, toggle: () => dispatch({ type: 'toggled' }) };
}

export function Sidebar() {
  const { isOn, toggle } = useToggle({ identify: 'Sidebar open' });
  return <button onClick={toggle}>{isOn ? 'Close' : 'Open'}</button>;
}
```

A component that calls it with no label calls React's hook: the label must be given on every render of a component or on none, and a component that keeps to one or the other may call it either way.

## A label another library reports under {#shared-label}

The server keeps one value per label, whichever library reports it. A store of another library (a Zustand store, a Redux store) connected under a label a hook holds takes it, and the hook goes quiet; whichever changes next takes the label back. In development, while a session is on, a warning names the label, once. Give each its own label, and the agent reads both.

<p class="next">Next <a href="/libraries/react/use-report">Any value with useReport</a></p>
