---
title: React State Management Without Unnecessary Re-Renders
description: Why a React component re-renders, and how Context, selectors, memo and pods narrow it, with real Profiler counts for one todo tree built eight ways.
date: 2026-12-11
author: rocket-state-team
topic: state-management
keywords:
  - React re-renders
  - React.memo
  - React Context
  - selectors
  - Zustand
  - fine-grained reactivity
  - React Profiler
  - state management
takeaways:
  - A React component re-renders when its own state changes, when its parent renders, or when a context it reads changes; a state library adds a fourth cause, a changed subscription.
  - On the same 20-todo tree, toggling one todo ran 23 component functions with one plain Context and 2 with narrow Zustand selectors or Rocket State pods; the fewest that changed on screen is 2.
  - "A memoized Context value helps until a value changes: after that, every component that reads that Context runs, and React.memo rows stop only the rows whose props are unchanged."
  - In this run, a parent that re-rendered for its own reasons re-ran its children in all eight setups (3 components where the rows are memoized, 23 or 63 where they are not), and React.memo on the shell's children brought each of them to 0.
  - A batch such as launchPods() did not change React's render counts in this run, because React already batches; it changed how often a satellite or store listener outside React ran.
faq:
  - question: Does React Compiler make this unnecessary?
    answer: It makes part of it unnecessary. React's documentation says the compiler applies memoization when your app is built, so that a child does not re-render when unrelated state changes, and that useMemo and useCallback remain as an escape hatch. The page we read does not say how it treats Context or a store's subscription, and the counts here are from builds without the compiler. Rocket State's React compatibility page says its hooks work with the compiler and was checked on React 19 with compiler version 1.0.
  - question: Why count component runs and not milliseconds?
    answer: A count is the same on every machine and every run, and it answers the question this article asks, which components ran. What a run costs in a large tree is for a Profiler on your own tree to say.
order: 28
---

React draws your screen from components, which are functions. A component re-renders when React runs its function again, and the re-render is unnecessary when it draws exactly what it drew before. Three things start one: the component's own state changed, a parent component rendered, or a context it reads changed (a context is React's built-in way to share one value with many components). A library that keeps state outside React adds a fourth: a subscription to a piece of that state.

We measured how much each fix narrows this on one todo app written eight ways: four with Context, two with Zustand and two with Rocket State pods. State is the information an app remembers, here a list of 20 todos plus a theme. A selector is a function that picks the slice of a store a component needs; a pod is Rocket State's reactive value, and every field of one is a pod of its own. Toggling one todo ran <Fact name="rerenders.contextPlainToggle" /> components in the plainest Context version and <Fact name="rerenders.zustandNarrowToggle" /> in the narrowest Zustand and pod versions. We build Rocket State; the pod rows come from our own run, and the script is in the repository. We count component runs, not milliseconds.

## Why does a React component re-render?

React re-runs a component function for four reasons, and only the last involves a state library.

1. **Its own state changed.** A `useState` or `useReducer` update in that component.
2. **Its parent rendered.** React re-renders the children of a component that rendered, whether or not their props changed. [`React.memo`](https://react.dev/reference/react/memo) is how a child opts out: it compares each prop with `Object.is` and skips the render when none differ. React's documentation calls this an optimization, not a guarantee.
3. **A context it reads changed.** Every component that calls `useContext` for a context re-renders when the provider's value is a different object by `Object.is`. [React's `useContext` page](https://react.dev/reference/react/useContext) says `memo` does not stop a component receiving a new context value.
4. **A store it subscribes to changed.** A hook built on [`useSyncExternalStore`](https://react.dev/reference/react/useSyncExternalStore) re-renders its component when the snapshot it returns is a different value by `Object.is`.

<BlogVisual id="rerenders.reasons" />

A re-render is not a DOM update: React runs the function, compares what it returned and touches the page only for the difference. And because `Object.is` decides most outcomes, a value that is a new object on every render, with the same contents, counts as a change. Whether a re-render costs enough to matter is a question for a Profiler on your tree. This article counts how many components run.

## How was it measured?

We built one todo app eight times, ran the same six steps on each, and counted the component functions that ran.

The tree is the same in every version: a shell, a header that shows the number of open todos, a list of 20 rows (a checkbox and a title each), and a badge that shows the theme. Even-numbered todos start done. The steps: toggle todo 3; edit its title; change the theme, which no todo reads; finish the nine open todos at once; re-render the shell, which has a `useState` that nothing reads; re-render the Context provider for a reason that is not in its value (Context versions only).

| Name | State lives in | How each part subscribes |
| :-- | :-- | :-- |
| `context-plain` | One Context, value memoized with `useMemo` | Every component calls `useContext`; rows are plain components |
| `context-memo` | The same Context, stable action functions | Rows wrapped in `React.memo` |
| `context-split` | Three Contexts: todos, actions, theme | Rows wrapped in `React.memo` |
| `context-inline-value` | One Context, value made inline on each render | Rows wrapped in `React.memo` |
| `zustand-narrow` | A Zustand <Fact name="rerenders.zustand" /> store | A narrow selector in every component; the list selects only the ids, each row its own todo |
| `zustand-whole-list` | The same store | The list selects the whole array; rows wrapped in `React.memo` |
| `rocket-leaves` | Rocket State pods | <code>&lt;Satellite.Each&gt;</code> with a <code>&lt;Satellite&gt;</code> leaf for each checkbox and each title |
| `rocket-hooks` | The same pods | <code>&lt;Satellite.Each&gt;</code>; each row is a component that calls `usePodValue` twice |

Every update is written as each library's documentation shows it: a function that copies the todo that changed and keeps the others, or a pod `.set()` on one field. So an unchanged todo keeps its object in every setup, which is what lets `React.memo` work.

Each component calls a one-line counter in its body, and the header, the badge and every row sit in a React [<code>&lt;Profiler&gt;</code>](https://react.dev/reference/react/Profiler), which reports each commit that updated something inside it. The two ways agree on all <Fact name="rerenders.results" /> results (8 setups, 6 steps). It all runs in jsdom under `act`, on React's development build, without `StrictMode` (which would double the numbers). After every step a script reads the page and checks that all eight versions show the same thing; they do. Each run, run again, printed the same counts.

<RecipeSource path="blog/react-state-without-unnecessary-re-renders" />

## How does Context decide who re-renders?

Context re-renders every component that reads it whenever the provider's value is a different object, and a component cannot ask for only one field. The memoized single-value provider (`context-memo`), reduced to its essential lines:

```tsx
const value = useMemo(
  () => ({ todos, theme, setTheme, toggle, rename, finishAll }),
  [todos, theme, toggle, rename, finishAll],
);
return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
```

Changing the theme replaces `value`, so the header, the list and the badge all ran again. Only the badge needed to. The rows did not run: they are `memo` rows and their props were unchanged. The full example is in the repository.

| Setup | Toggle one | Edit a title | Change theme | Finish 9 todos |
| :-- | --: | --: | --: | --: |
| `context-plain` | <Fact name="rerenders.contextPlainToggle" /> | <Fact name="rerenders.contextPlainTitle" /> | <Fact name="rerenders.contextPlainTheme" /> | <Fact name="rerenders.contextPlainFinish" /> |
| `context-memo` | <Fact name="rerenders.contextMemoToggle" /> | <Fact name="rerenders.contextMemoTitle" /> | <Fact name="rerenders.contextMemoTheme" /> | <Fact name="rerenders.contextMemoFinish" /> |
| `context-split` | <Fact name="rerenders.contextSplitToggle" /> | <Fact name="rerenders.contextSplitTitle" /> | <Fact name="rerenders.contextSplitTheme" /> | <Fact name="rerenders.contextSplitFinish" /> |
| `context-inline-value` | <Fact name="rerenders.contextInlineValueToggle" /> | <Fact name="rerenders.contextInlineValueTitle" /> | <Fact name="rerenders.contextInlineValueTheme" /> | <Fact name="rerenders.contextInlineValueFinish" /> |
| Fewest that changed on screen | 2 | 1 | 1 | 10 |

Each number is how many component functions ran in that step.

- **Plain rows are the cost.** Without `memo`, any change to the value ran the header, the list, the badge and all 20 rows, so a theme change cost the same as a toggle.
- **Splitting the Context isolates the theme.** In `context-split` a theme change ran one component, the badge, the only reader of that Context. The price is three contexts, and deciding where each field goes.
- **The value's identity matters even when nothing changed.** When the provider re-rendered for a reason that is not in its value, `useMemo` kept all consumers still (<Fact name="rerenders.contextMemoProvider" /> ran). With the value built inline, <Fact name="rerenders.contextInlineValueProvider" /> consumers ran for nothing (`context-inline-value`). React's `useContext` page recommends `useMemo` and `useCallback` for this reason.

A title edit still ran the header in all four Context versions, although the open count was the same: a consumer cannot ask for part of the value.

## What does a selector change?

A selector lets a component subscribe to a slice of a store, and it re-renders only when the slice it returns is a different value. [Zustand's guide to preventing re-renders](https://zustand.docs.pmnd.rs/learn/guides/prevent-rerenders-with-use-shallow) says it compares the selected value with `Object.is`, and [react-redux's `useSelector` page](https://redux.js.org/react-redux/api/hooks) says it compares with `===` and that a selector returning a new object each time always re-renders. That is why Zustand offers `useShallow` and react-redux `shallowEqual`. We read those pages for the rule, and the counts below come from runs of Zustand. The essential lines of `zustand-narrow`:

```tsx
const openCount = useStore((state) => state.todos.filter((todo) => !todo.done).length); // Header
const ids = useStore(useShallow((state) => state.todos.map((todo) => todo.id)));         // TodoList
const todo = useStore((state) => state.todos.find((candidate) => candidate.id === id)!); // each Row
```

| Setup | Toggle one | Edit a title | Change theme | Finish 9 todos |
| :-- | --: | --: | --: | --: |
| `zustand-narrow` | <Fact name="rerenders.zustandNarrowToggle" /> | <Fact name="rerenders.zustandNarrowTitle" /> | <Fact name="rerenders.zustandNarrowTheme" /> | <Fact name="rerenders.zustandNarrowFinish" /> |
| `zustand-whole-list` | <Fact name="rerenders.zustandWholeListToggle" /> | <Fact name="rerenders.zustandWholeListTitle" /> | <Fact name="rerenders.zustandWholeListTheme" /> | <Fact name="rerenders.zustandWholeListFinish" /> |
| Fewest that changed on screen | 2 | 1 | 1 | 10 |

The list reads only the ids, and `useShallow` keeps the same array while the ids are the same, so the list did not run when a todo changed. Each row reads its own todo, so one row ran, and a title edit ran exactly one component. In `zustand-whole-list` the list selects the whole `todos` array, a new array after every todo change, so the list ran each time and `memo` had to stop the other 19 rows. It did; the list is the one extra run. The price of selectors is writing one per component, each returning the same value for the same data.

<BlogVisual id="rerenders.trees" />

## What does React.memo do, and what does it leave?

`React.memo` stops a component that rendered because its parent did, as long as its props are the same by `Object.is`. It does not stop a component that reads a context or a store, or one whose own state changed. In this tree it took the plain Context rows from <Fact name="rerenders.rowsPlainToggle" /> runs to <Fact name="rerenders.rowsMemoToggle" /> (toggle) and <Fact name="rerenders.rowsMemoFinish" /> (finish all), and left the header, list and badge running. It also asks for work: a memo row stays still only if every prop is stable. Our actions are wrapped in `useCallback` and our updates keep the object of every todo that did not change; passing `onToggle={() => toggle(todo.id)}` as a prop would run every row again. React Compiler, a build step that adds memoization for you, changes this part of the picture (see the FAQ); the counts here are from builds without it.

## What changes when every field has its own subscription?

When each field of the state is its own subscribable value, a component can read exactly what it shows, and nothing above it has to render to pass the value down. That is what pods do. A write copies the objects on the path to the key and keeps the rest, then tells only the code that read a pod on that path. The essential lines of `rocket-leaves`, written as [the quickstart](/learn/quickstart) shows:

```tsx
const openCount$ = pod(() => app$.todos.get().filter((todo) => !todo.done).length);
const Header = () => <h1>{usePodValue(openCount$)} open</h1>;

<Satellite.Each pod={app$.todos} keyExtractor={(todo) => todo.id}>
  {(todo$) => (
    <li>
      <Satellite>{() => <input type="checkbox" checked={todo$.done.get()} onChange={() => todo$.done.set((done) => !done)} />}</Satellite>
      <Satellite>{() => <span>{todo$.title.get()}</span>}</Satellite>
    </li>
  )}
</Satellite.Each>
```

A <code>&lt;Satellite&gt;</code> re-renders only itself when a pod it read changes, and <code>&lt;Satellite.Each&gt;</code> renders one row per item of a list pod and gives each row its item's pod. The row function reads no pod itself, so it ran zero times in the four state steps.

| Setup | Toggle one | Edit a title | Change theme | Finish 9 todos |
| :-- | --: | --: | --: | --: |
| `rocket-leaves` | <Fact name="rerenders.rocketLeavesToggle" /> | <Fact name="rerenders.rocketLeavesTitle" /> | <Fact name="rerenders.rocketLeavesTheme" /> | <Fact name="rerenders.rocketLeavesFinish" /> |
| `rocket-hooks` | <Fact name="rerenders.rocketHooksToggle" /> | <Fact name="rerenders.rocketHooksTitle" /> | <Fact name="rerenders.rocketHooksTheme" /> | <Fact name="rerenders.rocketHooksFinish" /> |
| Fewest that changed on screen | 2 | 1 | 1 | 10 |

In `rocket-leaves` the toggle ran the header (the open count changed) and one checkbox, the title edit ran one title, and finishing nine todos ran the header once and nine checkboxes. `rocket-hooks` uses an ordinary component per row, with `usePodValue(todo$.done)` and `usePodValue(todo$.title)`, and gets the same counts with a row as the unit. In these four steps nothing ran beyond what changed on screen. That is a measurement of these steps on this tree, and the next section shows a step where `rocket-leaves` ran more than the others.

<BlogVisual id="rerenders.grid" />

## What happens when a parent re-renders?

A parent that renders for its own reasons re-runs its children in React whatever state library sits below, and `React.memo` on the children stops it. Our shell has a `useState` that nothing reads. Re-rendering it gave these counts, shell excluded:

| Setup | Components that ran when the shell re-rendered | With the shell's children in `React.memo` |
| :-- | --: | --: |
| `context-plain` | <Fact name="rerenders.contextPlainShell" /> | <Fact name="rerenders.contextPlainShellMemo" /> |
| `context-memo` | <Fact name="rerenders.contextMemoShell" /> | <Fact name="rerenders.contextMemoShellMemo" /> |
| `context-split` | <Fact name="rerenders.contextSplitShell" /> | <Fact name="rerenders.contextSplitShellMemo" /> |
| `context-inline-value` | <Fact name="rerenders.contextInlineValueShell" /> | <Fact name="rerenders.contextInlineValueShellMemo" /> |
| `zustand-narrow` | <Fact name="rerenders.zustandNarrowShell" /> | <Fact name="rerenders.zustandNarrowShellMemo" /> |
| `zustand-whole-list` | <Fact name="rerenders.zustandWholeListShell" /> | <Fact name="rerenders.zustandWholeListShellMemo" /> |
| `rocket-hooks` | <Fact name="rerenders.rocketHooksShell" /> | <Fact name="rerenders.rocketHooksShellMemo" /> |
| `rocket-leaves` | <Fact name="rerenders.rocketLeavesShell" /> | <Fact name="rerenders.rocketLeavesShellMemo" /> |

<BlogVisual id="rerenders.parent" />

Setups with `memo` rows ran the header, list and badge and skipped the rows. The plain, narrow-selector and `rocket-hooks` setups, whose rows are not memoized, ran the 20 rows too. `rocket-leaves` ran the most, <Fact name="rerenders.leavesShellChildren" /> shell children, <Fact name="rerenders.leavesShellRows" /> row functions and <Fact name="rerenders.leavesShellLeaves" /> leaves, because it has the most components: the row function and two leaves per row, which are what let a toggle run only the header and one checkbox. The row function given to <code>&lt;Satellite.Each&gt;</code> is usually written inline and so is a new function each time its parent renders, which [Rocket State's lists page](/learn/react/lists) states. With `React.memo` on the shell's three children, all eight setups ran 0. For pods the practical rule is the same as for everyone: keep the component that owns the list from re-rendering for reasons of its own, or put `memo` on its boundary.

The provider case in the Context section is the same rule seen from the other side: a provider that re-renders for its own reasons gives its consumers a new value unless `useMemo` keeps the old one.

## What does batching change?

React already groups several updates made in one event into one render, so a batch API did not change render counts in this run: finishing the nine open todos as nine separate writes in one event produced the same counts as one batched write, in all eight setups. What a batch changes is the work outside React. This is the same nine writes with no components, counting how often a reaction ran (our script `batching.mjs`):

<<< @/.vitepress/theme/blog/articles/react-state-without-unnecessary-re-renders/captured/batching.txt

<BlogVisual id="rerenders.batch" />

A satellite is a function that re-runs when the pods it read change. Inside `launchPods()` it ran once and saw the final value. Zustand got the same result with one `set()` call for all the changes. If your reactions are a log, a sync to a server or a derived value, a batch is where that work gets smaller. If your only reaction is a React render, React has already done it.

## Which approach should you use?

Pick by the counts your tree needs, and measure the tree you have.

- **Context is enough when the state is small or changes rarely**, such as a theme or the signed-in user, or when there are few consumers. If you keep it, memoize the value, split it by how fields change, and put `React.memo` on rows: that got our tree within 1 or 2 components of the minimum on a toggle. [React Context vs external state management: when to switch](/blog/react-context-vs-external-state-management) covers where that stops being enough.
- **A selector store is enough when each component can name its slice.** Zustand with narrow selectors matched the pods on every state step here.
- **Pods remove the selector and the memo from the state steps.** What they ask: writes are calls to `.set()` rather than assignments, a component reads with `usePodValue()` or inside a <code>&lt;Satellite&gt;</code> (`.get()` in a body does not subscribe), and the package ships as 0.1 alpha pre-releases, so pin the exact version you try. On size: the whole React entry, which includes the core, is held to <Fact name="size.rocket-state/react" />, and the core alone to <Fact name="size.rocket-state" />. Those are limits that fail the build, not what your page pays, and the two do not add up ([bundle size](/why/bundle-size)). Its [trade-offs page](/why/trade-offs) lists the rest.
- **Other libraries** have subscription models of their own and were not run here. For Legend-State, read [Rocket State vs Legend-State: fine-grained reactivity](/blog/rocket-state-vs-legend-state); for speed on a large table, [benchmarking React state management](/blog/react-state-management-benchmark).

What the test covers: 20 todos, one tree, jsdom, React's development build, no `StrictMode`, no concurrent features, and counts of component runs. Milliseconds on a phone or in your app are for your own Profiler to say. React Compiler, Redux and context-selector libraries were not run.

## How do you reproduce it?

Put a <code>&lt;Profiler&gt;</code> around the parts you care about, or record the toggle in React DevTools' Profiler, and compare the counts with the tables above; our script mounts each setup with `createRoot` under `act`, runs the six steps and prints one line of counts per step. To build the pod version of a todo list, follow the [engine quickstart](/learn/quickstart); it says what React renders for a tick, an edit, an add and a clear.

<RecipeSource path="blog/react-state-without-unnecessary-re-renders/run.tsx" />
