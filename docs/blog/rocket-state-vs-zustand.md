---
title: 'Rocket State vs Zustand: Speed, DX and AI Debugging'
description: 'The same cart in Zustand and Rocket State: render counts, every stored benchmark row, the cost of moving, and where each fits best. By the Rocket State team.'
date: 2026-12-12
author: rocket-state-team
topic: state-management
keywords:
  - Zustand alternative
  - Zustand
  - state management
  - selectors
  - re-renders
  - benchmark
  - MCP
  - migration
takeaways:
  - With one selector per field, Zustand re-rendered the same components that pods did in our five-write cart test; what differs is the code you write and the work that runs around each write.
  - In the stored benchmark Rocket State has the lowest mean on every speed row and most memory rows, and Zustand's mean is lower on the startup and size rows, where Rocket State's engine spends its bytes.
  - 'You can keep Zustand and still let a coding agent read the store: one middleware around the state function, one development-only line, and one command that starts the MCP server (the protocol an agent uses to call outside tools).'
  - 'An adapter and Rocket State''s own pods do not report the same things: the adapter shows the action name your set carried, and pods can add origins, derived values and the component each change woke.'
  - Zustand fits best when stores are small and a smaller bundle matters most; pods fit best on a screen with long lists, many fields that change on their own, or derived values.
faq:
  - question: Does the Zustand adapter need me to change my components?
    answer: No. It is a middleware around the function that makes the state, and one line that turns the session on. Components keep calling the store's hook as before.
  - question: What if I do not name my set calls?
    answer: The change is still reported, with every path before and after, but with no action. The adapter never invents a name, so give each write you want to find a name as the third argument of set.
  - question: Does Rocket State work with React 17?
    answer: Rocket State supports React 16.8 through 19. Zustand 5 needs React 18 or later. The adapter reads the store and plays no part in rendering.
  - question: Who ran the benchmark?
    answer: The Rocket State team wrote and ran it, and publishes its inputs, its rule and every row, including the ones where Zustand has the lower mean. You can run it yourself with pnpm bench:report.
order: 5
---

Zustand is a small library for holding your app's state, the information it remembers (a cart, a signed-in user), in one place called a store. A component asks the store for what it needs with a selector, a function that returns one slice of it. If you use Zustand, the question is which problem a change would solve. This article builds the same cart in Zustand and in Rocket State, counts what React rendered for the same five writes, and reads the stored benchmark rows against Zustand, including the rows where Zustand has the lower mean. It also shows how to let a coding agent read a Zustand store without moving anything.

We build Rocket State, and every number below comes from a file you can open, a command you can run, or the project's stored benchmark, which we ran ourselves.

## Should a Zustand user switch?

Start from a problem you can name; the cheapest first step needs no switch at all, because the adapter reads your store where it is. Two terms first. A pod is Rocket State's unit of state: a value in which every field is itself a pod, readable and writable on its own. The adapter is a middleware (a wrapper around the function that sets up your store) that reports the store you already have to a coding agent, defined further below. Here is how we would read the options:

| If this is true | Do this |
| :-- | :-- |
| Your stores are small and nothing is slow | Zustand already fits; add the adapter if you want an agent to read it. |
| You want your coding agent to read your store | Keep Zustand and add the adapter (below). |
| One screen has long lists or many fields that change on their own | Try pods on that screen, next to the store. |
| You need React 16.8 or 17, or want state and agent evidence from one engine | Consider moving, one store at a time. |

<BlogVisual id="zustand.ways" />

The rest of this article is the evidence for each row.

## How does a component read state in each library?

In Zustand a component calls the store's hook with a selector, and in Rocket State every field of a pod is a pod of its own, so the component reads the field directly. Zustand's `useStore` passes the selector to React's `useSyncExternalStore`, and the component renders again only when the selected value changes under `Object.is` ([Zustand: useStore](https://zustand.docs.pmnd.rs/reference/hooks/use-store)). Called with no selector, the hook subscribes the component to the whole store ([Zustand README](https://raw.githubusercontent.com/pmndrs/zustand/main/README.md)).

This is the cart as we ran it, with one selector per field (`render-counts.tsx`, variant A, abridged):

```tsx
const useCart = create<Cart>()((set) => ({
  items: [], coupon: '', user: { name: 'Ada' }, theme: 'dark',
  add: (item) => set((cart) => ({ items: [...cart.items, item] })),
  applyCoupon: (coupon) => set({ coupon }),
}));

function CartBadge() { return <b>{useCart((cart) => cart.items.length)}</b>; }
function CouponField() { return <b>{useCart((cart) => cart.coupon)}</b>; }
function UserName() { return <b>{useCart((cart) => cart.user.name)}</b>; }
```

And in pods (variant C, abridged). A pod made from a function, `pod(() => ...)`, is a computed pod: a value worked out from other pods, only when something reads it and one of its inputs changed.

```tsx
const cart$ = pod({ items: [], coupon: '', user: { name: 'Ada' }, theme: 'dark' });
const total$ = pod(() => totalOf(cart$.items.get(), cart$.coupon.get()));

function CartBadge() { return <b>{usePodValue(() => cart$.items.get().length)}</b>; }
function CouponField() { return <b>{usePodValue(cart$.coupon)}</b>; }
function UserName() { return <b>{usePodValue(cart$.user.name)}</b>; }
```

The pod version has no selector for `coupon` or `user.name`: reading `cart$.coupon` is the subscription. It still has a function where something is computed (`items.length`). That is the whole syntactic difference. The model underneath differs too. A Zustand store tells every subscriber about every write and lets each selector decide whether it cares. A pod keeps a list of the components that read it and tells only those ([how it works](/learn/how-it-works)).

## Do selectors make Zustand re-render more?

Not in our test, with one selector per field. We rendered five components (item count, total, coupon, user name, theme) in jsdom under React <Fact name="zustand.react" />, made five writes, and counted how many times each component function ran after its first render. Three versions of the cart: Zustand with selectors (A), Zustand with the hook called bare (B), and pods (C).

| Write | A: Zustand, selectors | B: Zustand, no selector | C: pods |
| :-- | :-- | :-- | :-- |
| add an item | badge, total | all five | badge, total |
| apply coupon ORBIT10 | total, coupon | all five | total, coupon |
| rename the user | user name | all five | user name |
| toggle the theme | theme | all five | theme |
| apply ORBIT10 again (same value) | none | all five | none |

<BlogVisual id="zustand.grid" />

Rendering is level between A and C. Two things are not. First, in B the same-value write still renders every component, because Zustand's `set` makes a new state object and a bare hook sees a new object. Second, the selectors run. After a rename, the two selectors that compute a value (the item count and the total) each ran once in A and returned the same result, so nothing rendered. In C they ran zero times, because neither read the user's name. Those counts are ours, from the capture of `render-counts.tsx`. React ran in development mode, which calls getSnapshot more than once, so we compare only the two computing selectors and make no claim about the totals.

<BlogVisual id="zustand.oneWrite" />

<RecipeSource path="blog/rocket-state-vs-zustand/render-counts.tsx" />

What this means for you: a careful Zustand developer gets the same renders. What Zustand asks is that you write and maintain those selectors, and a few have sharp edges. A selector that returns a new object loops in Zustand 5. We ran it, and React answered `The result of getSnapshot should be cached to avoid an infinite loop` and then `Maximum update depth exceeded`. The documented fix is `useShallow`, which compared by contents and rendered `1 ORBIT10`:

<<< @/../recipes/blog/rocket-state-vs-zustand/selector-pitfall.tsx#pitfall

With pods, a function that returns a new object re-renders its component whenever any pod it read changes; pass an equality function to keep it still ([Read state in a component](/learn/react/use-pod-value#isequal)).

## What do the stored benchmark rows say?

Rocket State has the lowest mean on <Fact name="bench.led.speed" /> of <Fact name="bench.tests.speed" /> speed rows and <Fact name="bench.led.memory" /> of <Fact name="bench.tests.memory" /> memory rows, and against Zustand alone the stored verdict is "ahead" on each of those. Zustand's mean is lower on the startup and size rows and on ready memory. It is the project's own benchmark, one table app on one machine; measure your app with the Profiler to see what it means for you.

The rows are the stored results of the repository's benchmark run. Both libraries build the same table app in real Chrome, and its method, sample counts and verdict rule (a difference of 1% or less is a tie, and "within noise" means the 95% intervals overlap) are set out in [the full benchmark, with the other libraries measured](/blog/react-state-management-benchmark). The Zustand app is the js-framework-benchmark's own, adapted to Zustand 5, and each of its rows subscribes with its own selector; Rocket State's app lists the rows with `<Satellite.Each>`, a list component whose rows need no subscription each.

<BlogVisual id="zustand.scorecard" />

In words:

- **Speed: ahead on <Fact name="zustand.speedAhead" /> rows.** The widest lead is creating 10,000 rows (<Fact name="zustand.create10kRocket" /> against <Fact name="zustand.create10kZustand" />). The closest row is swapping two rows, <Fact name="zustand.swapRatio" />, where the stored verdict is still "ahead". On partial update, select row and clear rows Zustand's mean over Rocket State's is <Fact name="zustand.partialOver" />, <Fact name="zustand.selectOver" /> and <Fact name="zustand.clearOver" />.
- **Memory: ahead on <Fact name="zustand.memoryAhead" /> rows.** With 1,000 rows on screen the figures are <Fact name="zustand.runMemoryRocket" /> against <Fact name="zustand.runMemoryZustand" />.
- **Ready memory.** The page before any row exists holds less in Zustand (<Fact name="zustand.readyMemoryRatio" />); Rocket State's figure buys the lead on every memory row once rows exist.
- **Startup and size.** Zustand's mean is lower on consistently interactive, total weight, first paint, and the uncompressed and brotli sizes, and lower but within noise on script bootup and main-thread work. Rocket State's engine adds bytes, and those bytes are the per-field subscriptions behind the speed rows; the reasoning is on [Trade-offs](/why/trade-offs#bytes). Consistently interactive and first paint follow the size of the bundle, not the speed of the library, as the report says in its own text.

The bytes are the plainest fact in the table. What each library adds to the same app, in gzip, is <Fact name="zustand.addedZustand" /> for Zustand and <Fact name="zustand.addedRocket" /> for Rocket State. You ship only the entry points you import, and each is held to a limit (<Fact name="size.rocket-state" /> for the core), and the engine's extra bytes are what the speed rows are made of. Bytes are paid once per page load and speed on every interaction after it; whether that trade pays depends on whether your app does enough interacting to feel it.

What the table covers. One table app, on one machine, in one session; a phone is a measurement for you to take. The apps follow each library's recommended pattern rather than doing literally the same steps (the Zustand app keeps a separate selected id; the Rocket State app keeps selection on the row). Every row is in [the full benchmark report](/why/report).

## What does it cost to move one store?

Less than a rewrite, because pods and Zustand run in the same app and a bridge carries a value between them. The guide [Coming from Zustand](/from/zustand) maps each piece. These are the parts that change:

| In Zustand | In Rocket State |
| :-- | :-- |
| `create()` store with actions inside | `pod()` with plain functions beside it |
| `useStore((state) => state.user.name)` | `usePodValue(app$.user.name)` |
| A selector that computes | `usePodValue(() => ...)`, or a computed pod to share it |
| `subscribe()` | `satellite()` or `.onChange()` |
| `persist` middleware | the `persist` option of `pod()` |
| `devtools` middleware | an `identify` label |
| `immer` middleware | not needed: write the child pod you mean |

The bridge from Zustand into a pod, run as in the guide (`bridge.tsx`, Zustand <Fact name="zustand.zustand" />, React <Fact name="zustand.react" />):

```tsx
function Greeting() {
  const name = useAppStore((state) => state.user.name); // still Zustand
  const name$ = useSyncedPod(name); // a read-only pod, current in this render
  return <Banner name$={name$} />;
}
const Banner = React.memo(function Banner({ name$ }: { name$: ReadonlyPod<string> }) {
  return <h1>Hello, <Satellite>{name$}</Satellite></h1>;
});
```

Renaming the user in the store, `Greeting` had rendered twice in total (the first render included) and `Banner` once, and the screen read `Hello, Grace`: only the `<Satellite>` (a component that updates just the text it shows) changed. A second bridge goes the other way, a `satellite()` that copies a pod into the store, and a pod write of `theme` reached `useAppStore.getState().theme`.

<RecipeSource path="blog/rocket-state-vs-zustand/bridge.tsx" />

Here is what you trade, in the guide's own list. Middleware that wraps `set` has no layer to wrap in pods, because most of what it did is built in; recipes cover the rest. State and actions no longer live in one object. Rocket State ships as 0.1.0-alpha pre-releases and a new version may change the API, so pin the exact version you try. Zustand 5 requires React 18 or later ([migration guide](https://zustand.docs.pmnd.rs/reference/migrations/migrating-to-v5)); Rocket State supports React 16.8 and later. Moving off pods is the walk back: `usePodValue()` reads a pod in any component.

## Can a coding agent read a Zustand store without moving it?

Yes, and for most Zustand teams this is the step to take first. An MCP server (the protocol a coding agent uses to call outside tools) shows a connected agent your running app's state and each change to it. The adapter's reporter, a Zustand middleware, reports the store you already have; it imports nothing of Zustand and none of Rocket State's engine. Three steps:

```ts
// 1. The store gets the reporter, inside your other middlewares, under a label
export const zustandCart = createStore<Cart>()(
  devtools(
    zustandReporter({ identify: 'ZustandCart' })((set) => ({
      items: [],
      coupon: '',
      add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
      applyCoupon: (code) => set({ coupon: code }), // no name given
    })),
  ),
);

// 2. The app turns reporting on, in development only
if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

```bash
# 3. Your coding agent's client starts the server
claude mcp add rocket-state -- npx rocket-state mcp
```

No model made the tool calls in this article. Our script made them (`coupon-both-routes.tsx`): they are the calls the server tells an agent to make, against the real `rocket-state mcp`. Here we applied the coupon `ORBIT10` to this store and to a pod cart in the same run, and the server returned these events (trimmed):

<<< @/.vitepress/theme/blog/articles/rocket-state-vs-zustand/captured/coupon-zustand.json

That write had no name, so the event has what changed and no `action`. A write given a name, such as `cart/add`, carries it as `action`; the reporter guesses none. Zustand's `devtools` middleware sends the same names to the Redux DevTools browser extension for a person to read ([Zustand: devtools](https://zustand.docs.pmnd.rs/reference/middlewares/devtools)), and the reporter reads them for a connected agent.

The pod cart in the same run, with labels, reported more:

<<< @/.vitepress/theme/blog/articles/rocket-state-vs-zustand/captured/coupon-pods.json

<BlogVisual id="zustand.coupon" />

One coupon write is three events. The first has an `origin`, a name the app passes with a write to say which code made it (`origin('CouponForm')`). The second is the derived total, recalculated because the path in `triggeredBy` (`PodCart.coupon`) changed. The third is the component hook that woke because the total changed. Those layers come from the engine's own reports; here is what each route gives a connected agent:

| What a connected agent can read | Zustand through the adapter | Pods |
| :-- | :-- | :-- |
| State under a label, every change before and after | yes | yes |
| The action name | the name, or the action object, you passed as the third argument of `set` (the `redux` middleware's actions included) | the writing code, where you pass an `origin` |
| Where a hydration or reset came from | `persist` and `reset`, marked | `origin()` of your choosing |
| A derived value and what recalculated it | no: selectors live in components | computed pods, with `triggeredBy` |
| Which component a change woke | no | hooks and `<Satellite>` with an `identify` label |

Both run in one session, as the capture above shows: one click came back as `zustand/ZustandCart` and `pod/PodCart` events, in the order they changed. Events are evidence, not proof: an event says what changed and in what order, not why the code was written that way. The step-by-step bug hunt for a Zustand store is in [how to debug Zustand state with AI and MCP](/blog/debug-zustand-with-ai-and-mcp).

<RecipeSource path="blog/rocket-state-vs-zustand/coupon-both-routes.tsx" />

Reporting is for development. It goes to `127.0.0.1` and keeps values under keys such as `password` and `token` in the app. With the session behind a `NODE_ENV` check, as above, nothing is reported in production; put the reporter behind the check too and the build carries none of the package ([Out of your production build](/libraries/zustand/setup#production)). The adapter entry is held to a gzip limit of <Fact name="size.rocket-state/adapters/zustand" />, and the adapter was run against <Fact name="releases.zustand" /> releases of Zustand, from <Fact name="zustand.zustandRange" />.

## Where does each fit best?

Zustand fits best when any of these is true:

- **Your stores are small and re-renders are not a measured problem.** The render test above shows that selectors already do the narrow subscribing for you.
- **Bytes matter more than field-level subscriptions.** Zustand adds <Fact name="zustand.addedZustand" /> to the benchmark app, and Zustand's mean is lower on the startup and size rows of the stored run.
- **You rely on its middleware.** `persist`, `immer`, `combine`, `redux` and third-party middleware wrap a store's `set`; pods cover most of what they do with their own API, and do not run Zustand's middleware.
- **Your only goal is agent visibility.** The adapter does that with nothing moved.

Pods fit best on one screen when you profile a long list, or many fields that change on their own, or derived values that run more often than their inputs change. Measure that screen in your own app, with the React Profiler, before and after. Rocket State ships as 0.1.0-alpha pre-releases, so pin the exact version you try.

## What is the next step?

Add the adapter first. It costs one middleware and one line, does not touch how your components render, and tells you what your store does. If a screen later earns a trial, follow the [Zustand library guide](/libraries/zustand/) for the agent side and the [engine quickstart](/learn/quickstart) for pods. To go deeper on rendering, read [React state management without unnecessary re-renders](/blog/react-state-without-unnecessary-re-renders).
