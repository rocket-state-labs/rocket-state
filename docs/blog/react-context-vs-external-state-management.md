---
title: 'React Context vs. External State: When Should You Switch?'
description: Context re-renders every reader when its value changes. We counted renders for one Context, split contexts, memoization, Zustand and pods, and when to switch.
date: 2026-12-11
author: rocket-state-team
topic: state-management
keywords:
  - React Context
  - state management
  - re-renders
  - useContext
  - Zustand
  - split contexts
  - useMemo
  - Rocket State
takeaways:
  - React's documentation says that every component that reads a context renders again when the provider's value changes, whichever part of the value the component shows.
  - In our count, memoizing the provider's value and wrapping readers in React.memo did not reduce the renders a state change caused, and splitting the value into several contexts did.
  - With selectors (functions that pick the value a component shows), a badge for the number of cart lines did not render when only a quantity changed; a Context holding the lines rendered it, in our run.
  - Context stays the right tool for values that change rarely and for handing each subtree its own instance, including an instance of a store.
  - The switch point is how often a value changes multiplied by how many components read it, so count the renders of one write before you move anything.
faq:
  - question: Does the React Compiler change this?
    answer: These counts were taken without the compiler. Rocket State's own suite also runs with the compiler on, and the compiler's documentation describes automatic memoization of components and hooks without describing context, so count renders in your own build before you decide.
  - question: Should server data live in Context or in a store?
    answer: In neither as a cache. Rocket State's async pod holds one request and its result and is not a cache by key; its documentation says to run a data-fetching library beside it when you need deduplication or a cache shared by key.
  - question: Can a store and Context be used in the same app?
    answer: Yes, and the seven-setup test does. The context carries the store or the pods to the subtree that needs them, and components read from the store with selectors.
order: 29
---

React Context is a way to hand one value to many components without passing it down one by one. The component that supplies the value is the provider, and each component that reads it is a reader. React's documentation says that when the provider gets a different value, React renders again (runs the component's code again to refresh the screen) all the readers, including a reader that shows a part of the value that did not change. For a theme or the signed-in user, which change rarely, that is a fair price and you should keep Context. For a value that changes many times a second and is read in many places, each write renders each reader.

So the point to switch is how often a value changes, multiplied by how many components read it. A store is a place outside your components that holds state (the information an app remembers: a theme, a user name, a cart count) and tells only the components that need each change. We counted renders for the same three values held seven ways, from one Context to a Zustand store. We build Rocket State, so we gave the Context setups every fix React's documentation offers, and we say where the counts tie. The counts are renders, not milliseconds.

## Is React Context a state management tool?

Context is a way to deliver a value, and the state itself still lives in `useState` or `useReducer`. React's documentation lists theming, the current account, routing and managing state as uses of context, and warns that it is easy to overuse: pass props, or pass JSX as `children`, before you reach for it ([Passing data deeply with context](https://react.dev/learn/passing-data-deeply-with-context)). Redux maintainer Mark Erikson makes the same point in his article on the difference: Context stores nothing and is a form of dependency injection, meaning it hands a component the thing it needs ([Why React Context is Not "State Management"](https://blog.isquaredsoftware.com/2021/01/context-redux-differences/), 2021).

Whether Context updates many places cheaply is a separate question, and the one this article measures.

## When does a Context update render a component?

A component that reads a context renders again whenever the provider is given a different value, compared with `Object.is`, and `React.memo` does not stop it ([useContext](https://react.dev/reference/react/useContext), [memo](https://react.dev/reference/react/memo)). The documentation names three ways to limit the cost:

- Wrap the value object in `useMemo`, so a provider that renders for another reason does not hand out a new object.
- Read the context in an outer component and pass the result to a `React.memo` child.
- Use separate contexts, as the reducer-and-context guide does for state and `dispatch` (the function that sends a change to a reducer) ([Scaling up with reducer and context](https://react.dev/learn/scaling-up-with-reducer-and-context)).

All three are fair baselines, so we measured all three.

## What does one write do in seven setups?

In our run, one context renders every reader on every write, memoizing helps only when the provider renders for another reason, and splitting or selecting renders one reader. The test app is a hypothetical shop with three values (`theme`, `userName`, `cartCount`), three readers that each show one of them, and a `Footer` that reads nothing. We rendered it in jsdom under React's `act`, made one write, and counted renders with `<Profiler>`; a second count, of each reader's own function calls, agreed in every case. The seven setups:

1. One context, value built in render.
2. One context, value in `useMemo`.
3. Setup 2, with `React.memo` on the three readers.
4. Setup 2, where each reader hands its value to a `React.memo` child.
5. Split contexts: one for each value.
6. A [Zustand](https://zustand.docs.pmnd.rs/) store made by the provider, carried by a context, read with selectors (functions that pick the value a component shows).
7. Rocket State pods (its reactive values) made by the provider, carried by a context, read field by field.

Setups 5 and 7, trimmed:

<<< @/../recipes/blog/react-context-vs-external-state-management/variants.tsx#split

<<< @/../recipes/blog/react-context-vs-external-state-management/variants.tsx#pods

What we measured, after one write each:

- **One context (setups 1 to 4):** a theme change, a rename and a cart addition each rendered all <Fact name="reactContext.oneContextReaders" /> readers, so a cart write rendered the readers of the theme and the name too.
- **`useMemo` on the value (setup 2):** a provider that re-rendered for a reason the value does not carry (a route change) rendered <Fact name="reactContext.routePlain" /> readers with a plain value and <Fact name="reactContext.routeMemo" /> with `useMemo`. For a write to the state in the value, nothing changed.
- **`React.memo` on the readers (setup 3):** no change, as React's documentation says.
- **A `React.memo` child (setup 4):** the reader still rendered; the child rendered only for its own value. It helps when the child is the costly part.
- **Split contexts, Zustand and pods (setups 5 to 7):** each write rendered <Fact name="reactContext.splitReaders" /> reader, and the route change rendered <Fact name="reactContext.splitRoute" />.
- **<Fact name="reactContext.additions" /> cart additions, each its own event:** <Fact name="reactContext.burstOneContext" /> reader renders in setups 1 to 4 and <Fact name="reactContext.burstSplit" /> in setups 5 to 7.
- **`Footer`:** <Fact name="reactContext.footer" /> renders in every setup, because the provider receives it as `children`.

<BlogVisual id="reactContext.setups" />

The mechanics behind each result are in [React state management without unnecessary re-renders](/blog/react-state-without-unnecessary-re-renders). The point here is the decision: with three separate values, a context for each renders as little as a selector does. The counts do not show cost, and React's documentation says `memo` is worth adding only when a component renders often with the same props and its render is expensive. Measure with the React Profiler before you change anything.

<BlogVisual id="reactContext.burst" />

## What can a store do that split contexts cannot?

A selector can keep a reader still when the value it computes from the state is the same, while a context reader has only the value the provider gave it. Splitting works when the values are separate. It does not reach readers that need different views of one value, and a context for each row of a list is a context for each row.

We held a cart as a list of lines, gave a badge the job of showing how many lines there are, and changed the quantity of one line from <Fact name="reactContext.linesQuantityBefore" /> to <Fact name="reactContext.linesQuantityAfter" />. The list changes; the number of lines does not.

| How the lines are held | `LineCount` badge function ran | Its `React.memo` child ran |
| :-- | :-- | :-- |
| Context holding the lines | <Fact name="reactContext.linesContext" /> | n/a |
| Context, badge hands the count to a `React.memo` child | <Fact name="reactContext.linesMemoBadge" /> | <Fact name="reactContext.linesMemoChild" /> |
| Zustand selector, `state.lines.length` | <Fact name="reactContext.linesZustand" /> | n/a |
| Rocket State selector, `usePodValue(() => lines$.get().length)` | <Fact name="reactContext.linesPods" /> | n/a |

<BlogVisual id="reactContext.derived" />

In every setup the quantity reader rendered once, as it should. We then rendered <Fact name="reactContext.scaleReaders" /> components that show only the user name. One cart write ran <Fact name="reactContext.scaleCartOneContext" /> of them in setups 1 and 2 and <Fact name="reactContext.scaleCartSplit" /> in setups 5, 6 and 7, while a rename ran all <Fact name="reactContext.scaleRename" /> in every setup, because they all show it. A write renders the readers of what changed, plus every reader of the context that carries it.

## Where is Context still the right tool, even beside a store?

Context is the right tool for injection, meaning handing each part of the tree its own instance of something, and for values that rarely change. The same pattern carries a store: the provider makes the store once, the context's value is that store and never changes, and the readers select from it. Zustand's documentation recommends this when each tree needs its own store ([Initialize state with props](https://zustand.docs.pmnd.rs/learn/guides/initialize-state-with-props)), and a global one needs no provider ([comparison](https://zustand.docs.pmnd.rs/learn/getting-started/comparison)). Setups 6 and 7 are that pattern.

Three cases where we would keep Context or add it beside a store:

- **A theme, a locale, the signed-in user.** These change rarely, and every reader should render when they change.
- **One copy of state for each widget, wizard or test.** A module-level store is one value for the whole app; a context gives each subtree its own copy ([recipe](/recipes/structure#scoped-state)).
- **A server render.** A pod made at module level exists once for the whole server process, so a request's data must not be written into it. Rocket State's documentation uses `usePod()` plus a context for this ([Server rendering](/learn/react/server-rendering#per-request)).

## How do you decide?

Count what one write renders, then use these questions. They are our recommendation, built on those counts.

| Question | If yes |
| :-- | :-- |
| Does the value change rarely (a theme, a locale, the signed-in user)? | Keep Context. |
| Is it read by a few components, or by readers that all show it? | Keep Context. A render that shows the new value is not wasted. |
| Do the values change independently, and can you name each one? | Split the contexts, and memoize each value that is an object. |
| Does a write change a value that readers only partly show, or does it happen many times a second to many readers? | Move that state to a store with selectors. |
| Does each subtree, widget, request or test need its own copy? | Keep a context as the delivery, and put a store inside it. |
| Is it data from a server? | Neither is a cache. Use a data-fetching library beside whichever you choose. |

<BlogVisual id="reactContext.decide" />

[React state management without unnecessary re-renders](/blog/react-state-without-unnecessary-re-renders) goes further into avoiding re-renders, and [the best React architecture for vibe coding](/blog/react-architecture-for-vibe-coding) covers where state lives in an app a coding agent also edits.

## What does switching cost?

The cost is a dependency, a new way to write updates, and a migration you can do one provider at a time. Each setup, by the criteria we could source:

| Criterion | Context (with `useMemo`, split contexts) | Zustand | Rocket State pods |
| :-- | :-- | :-- | :-- |
| Dependency | None, it ships with React. | A package; its <Fact name="reactContext.zustand" /> `package.json` lists React 18 or later as a peer dependency. | A package, for React 16.8 and later. Gzip limits the project checks, not measurements of your app: core <Fact name="size.rocket-state" />, React entry <Fact name="size.rocket-state/react" />. |
| What a reader subscribes to | The whole value of each context it reads. | The result of a selector. | A field or a selector. |
| Updates in a transition (React's way to render a change in the background) | Supported for `useState`. | Zustand <Fact name="reactContext.zustand" /> reads its store with `useSyncExternalStore`, and React's documentation says a store mutated during a transition makes React fall back to a blocking update. | The same: React renders an outside store's change at once ([from Context](/from/context#what-you-give-up)). |

Rocket State is in its pre-release series: pin the exact version you tried, as its documentation advises ([trade-offs](/why/trade-offs#new)), because the API may change until the first full release. For Rocket State, the migration goes one provider at a time, with `useSyncedPod()` to bridge a Context value in and a small component to bridge back ([guide](/from/context#moving-over)). React recommends `useState` and `useReducer` where they are enough ([useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore)).

## Can a coding agent read state held in Context?

The MCP server (the protocol a coding agent uses to call outside tools) can report the `useState` and `useReducer` that feed a provider if each hook has a label, and no new state library is needed. The hooks come from `rocket-state/adapters/react` and take `{ identify: 'Cart' }` as one more argument (a label); without it they are React's own. We rendered a provider like the ones above, clicked its button in jsdom, and called the server's tools from a script of ours over MCP, the way a client makes them, so this is what a tool call returned. This is what `wait_for_event` returned, trimmed:

<<< @/.vitepress/theme/blog/articles/react-context-vs-external-state-management/captured/wait-for-event.json

<BlogVisual id="reactContext.agent" />

The event names the hook, the action and the path, and, on React 19.1 and later in development, the origin: the component whose button made the change. It reports the hook's state, not the context's value: to report a context's value, wrap it in `useReport()` ([docs](/libraries/react/use-report)). Reporting is for development: with no session turned on, the hooks send nothing.

## Where does Context fit best?

Context fits best where the value changes rarely, where its readers all show what changed, or where your count shows renders you do not mind. What these tests cover:

- **A model shop.** Three values and three readers keep the count readable. Renders are counted, not timed: the tables show how many components render, the quantity a store changes.
- **A development build, jsdom, no StrictMode, no React Compiler.** The counts were taken without the compiler, whose documentation does not describe context.
- **One write per `act`.** React batches writes made in one event into one render; the <Fact name="reactContext.additions" />-write test used a separate event for each.
- **We build Rocket State.** Setup 6 reads a Zustand store with selectors and renders what the pods render: the counts belong to the selector pattern, which Rocket State's pods share.

## How do you try it yourself?

Install `react`, `react-dom`, `rocket-state`, `jsdom` and `tsx`, and count renders around one write. These are the essential lines of the two setups we compared in `try-it.tsx`:

<<< @/../recipes/blog/react-context-vs-external-state-management/try-it.tsx#compare

The full example is in the repository:

<RecipeSource path="blog/react-context-vs-external-state-management" />

With a theme reader beside the cart badge, the file printed this in our capture, which loaded it with a TypeScript loader of its own, on React <Fact name="reactContext.react" /> and rocket-state <Fact name="reactContext.release" /> (the file's first lines give `npx tsx try-it.tsx` as the command for your machine):

<<< @/.vitepress/theme/blog/articles/react-context-vs-external-state-management/captured/try-it.txt

In B the context only gives the setups the same shape: a module-level pod needs no context.

To move one provider and keep the rest, follow [Coming from Context and useState](/from/context). To build your first pods and components, start with the [engine quickstart](/learn/quickstart).
