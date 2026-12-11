---
title: React's hooks report commits, not renders
description: Why the hooks of rocket-state/adapters/react report from effects after a commit, and what the agent reads under StrictMode, Suspense, transitions an urgent update overtook, a hidden Activity and server rendering.
---

# Commits, not renders

<p class="lede">React renders more often than it commits: twice in StrictMode, again when a transition is overtaken, and not at all to the screen when a component suspends. The hooks report only what React committed, from effects, so the agent reads what the screen showed, never a render React threw away.</p>

<ReactCommitCycle />

## From effects, never from a render {#effects}

A render is React working something out. It may throw that away: a component that suspends, a transition an urgent update overtakes, the second render of StrictMode, a render on a server. A commit is what reached the screen, and effects run after it. So each labelled hook reports from an effect of its own:

- **When the component mounts**, its value as the first commit showed it.
- **After every commit that changed it** (`Object.is`), with the actions that commit's render applied.
- **When it unmounts**, the label ends.

The hooks hold no state of their own and never make a component render. The reports of one turn leave as one request, in the background. Where a `<ViewTransition>` animates a change, React runs effects once the animation has finished, so the report follows the screen by one animation.

## StrictMode {#strict-mode}

In development, StrictMode renders every component twice, and right after a component mounts cleans up its effects and sets them up again. The report goes on as it was through that remount: the server hears of the mount once, and of no ending. A shop mounted in `<StrictMode>`:

<HubRows tool="list_events" call='since: "0-0", detail: "changes"'>
<HubRow type="useReducer/Cart" changes="Cart → []" />
<HubRow type="useState/Coupon" changes='Coupon → ""' />
<HubRow type="useMemo/Total" changes="Total → 0" />
</HubRows>

- **Each change is one event.** React 19's StrictMode calls a reducer twice for each action, the second call right after the first with the same state and action; the action is listed once.
- **A numbered label keeps its number** through the remount: `Row#2` stays `Row#2`.
- **When the component really unmounts**, the label ends, once.

## A transition overtaken {#transitions}

React may hold a transition back and commit later updates first. The render that applies the transition at last applies the later updates again after it, from the state before it, and its commit lists all it applied. A score, a transition that suspends, and a click while it waits:

```tsx
import React, { Suspense } from 'react';
import { useReducer } from 'rocket-state/adapters/react';

// The bonus's artwork loads once: a score of 10 or more waits for it
const bonusArt = new Promise<string>((resolve) => setTimeout(() => resolve('★'), 2000));

function Board({ score }: { score: number }) {
  const art = score >= 10 ? React.use(bonusArt) : '';
  return (
    <p>
      {score} {art}
    </p>
  );
}

export function Score() {
  const [score, dispatch] = useReducer((total: number, step: number) => total + step, 0, {
    identify: 'Score',
  });
  return (
    <>
      <button onClick={() => React.startTransition(() => dispatch(10))}>Bonus</button>
      <button onClick={() => dispatch(1)}>Point</button>
      <Suspense fallback={<p>Loading</p>}>
        <Board score={score} />
      </Suspense>
    </>
  );
}
```

<HubRows tool="list_events" call='since: "0-0", detail: "changes"' caption="The bonus's render suspended and was thrown away; the point committed first; then the bonus and the point again, from 0.">
<HubRow type="useReducer/Score" changes="Score → 0" />
<HubRow type="useReducer/Score" action="1" changes="Score 0 → 1" />
<HubRow type="useReducer/Score" action="{ batched: [10, 1] }" changes="Score 1 → 11" />
</HubRows>

- **An action is listed with every commit that applied it.** The point is in the second event and again in the third, because React applied it twice: that is what the screen went through.
- **The origin names the calls since the component's last commit**, which are not always the actions it lists: a dispatch a transition holds back is named by the first commit after it, which does not apply it, and not by the later commit that does.
- **A transition that never commits** (it suspended, and the reader went elsewhere) reports nothing.

## Suspense {#suspense}

A component that suspends as it mounts has rendered and holds a state, but nothing of it was committed: it has no label yet. It appears when React commits it, with the value the screen then shows:

<HubRows tool="list_events" call='detail: "changes"' caption="Nothing while the fallback was on screen; one event as the profile was committed.">
<HubRow type="useState/Profile" changes='Profile → "Ada"' />
</HubRows>

A component that was on screen and suspends in a transition keeps what it showed, and its label keeps the value it reported.

## A hidden `<Activity>` {#activity}

`<Activity mode="hidden">` (React 19.2 and later) keeps a subtree and its state, and goes on rendering it, but cleans its effects up. To the hooks, hiding is an unmount and showing a mount: the label ends while hidden and is live again when shown, with the value shown then and no action.

<HubRows tool="list_events" call='since: "0-0", detail: "changes"' caption="A count of 1, hidden, raised by 10 while hidden, then shown.">
<HubRow type="useReducer/Count" changes="Count → 0" />
<HubRow type="useReducer/Count" action='{ type: "add", step: 1 }' changes="Count 0 → 1" />
<HubRow type="useReducer/Count" flag="ended" />
<HubRow type="useReducer/Count" changes="Count → 11" />
</HubRows>

- **What changed while hidden has no event**, and no action: the next event shows the value the screen shows as it comes back.
- **`ended` here means hidden.** The state is kept, and the label comes back. `status` says `"at event …: its report was stopped, and get_state no longer shows it"` until then.
- **A hook mounted hidden** is reported once it is first shown; a session that starts while it is hidden is not told of it.

## On a server {#server}

`renderToString` and React's streaming renders commit nothing, so a labelled hook renders as React's does there, reporting nothing and throwing nothing. The browser's hydration commits, and reports. A Server Component cannot call hooks at all: what it hands a client component is reported there.

## A session that starts later {#later}

A hook mounted before the session starts is told to it as it starts: each label with the value its last commit showed. The agent's first `get_state` holds every mounted labelled hook, whenever the session began.

<p class="next">Next <a href="/libraries/react/labels">Labels, instances and endings</a></p>
