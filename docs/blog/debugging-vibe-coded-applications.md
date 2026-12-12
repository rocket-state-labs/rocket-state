---
title: The Complete Guide to Debugging Vibe-Coded Applications
description: 'Debug an app your AI built: ask one question about the click, check the state, give your agent evidence, and use copyable prompts. A real cart bug, fixed.'
date: 2026-12-12
author: rocket-state-team
topic: vibe-coding
keywords:
  - vibe coding debugging
  - debug AI generated code
  - application state
  - AI coding agents
  - MCP
  - React
  - Zustand
  - beginners
takeaways:
  - 'One plain question sorts many bugs in an AI-built app: whether the click changed anything the app remembers, or the state is right and the screen wrong.'
  - State is the information an app remembers while it runs, such as what is in the cart; before and after values from a click let your agent check its guess against what the app held.
  - Ask the agent to say which link is wrong before it edits any code, then fix one cause, write a test that fails first, and run it.
  - If your app uses Zustand, Redux, React's own state or a store of your own, one reporter around the store lets Rocket State's MCP server show your agent what each click changed, in development.
  - 'The method works without any tool: print the state at the moment of the click, paste it to your agent, and ask the same questions.'
faq:
  - question: Can I use Cursor or Codex instead of Claude Code?
    answer: Yes. The server is started with the command npx rocket-state mcp, and any client that speaks MCP can start it. The documentation lists the settings for a JSON configuration file, for Codex's configuration file and for a client that connects by URL.
  - question: Why does the first event show the whole cart?
    answer: A store is reported once as soon as it is connected, and that first report counts everything in it as changed. The bookmark that status returns comes after it, so a wait from that bookmark returns only what your click changed, each value before and after.
  - question: Does it need a specific React version?
    answer: The React hooks adapter is documented for React 16.8 to 19. The versions the code in this article ran on are listed in the worked example.
order: 21
---

You asked an AI coding tool for a shop, and it built one. Now you click "Add to cart" and something is wrong, and the tool's fixes keep missing. Most of the time one plain question tells you where to look: **did the click change anything the app remembers?** If it did not, the bug sits before the memory: the click never got there. If it did, and the screen is still wrong, the bug sits after it: the screen did not follow.

This guide turns that fork into a method. You get a seven-step checklist, copyable prompts, and one real cart bug found, fixed and tested. What the app remembers is called state, and the example reads it with Rocket State, an open-source project. The method works with any tool that shows the state.

## What is state, and where can a bug hide?

State is the information an app remembers while it runs: the items in a cart, whether a menu is open, the text typed into a box. Code keeps it in a store (a named place for shared state) or inside a component (one piece of the screen).

A typical click follows one path. The click runs a handler (a function that reacts to the click). The handler changes the state. The screen redraws from the state. So a bug can be placed in one of three links:

1. **Click to state.** The handler never ran, or stopped early, so the state did not change.
2. **The state itself.** The state changed, but to a wrong value.
3. **State to screen.** The state is right, but the screen did not redraw from it.

You can only see the screen, so the three can look the same: "it is broken". A tool that sees only the screen, or only your words, has to guess between them.

<BlogVisual id="debug.links" />

| What you see | Link to check first | The question to answer |
| :-- | :-- | :-- |
| Nothing happens when I click | Click to state | Did any state change at all? |
| Something changes, but it is wrong | The state itself | What was the value before, and after? |
| The cart panel is right, the icon is not | State to screen | Does the state already hold the right value? |

For the third row, [a cart badge that never updates](/blog/when-your-ai-agent-can-see-application-state) walks through a full case. For a tool that keeps repeating a failed fix, see [Why your AI coding agent keeps failing to fix the same bug](/blog/why-your-ai-agent-keeps-failing-to-fix-the-same-bug).

## How do you debug an AI-built app, step by step?

Debug in seven steps, whatever your tool is. Steps 3 and 4 are where evidence replaces guessing.

1. **Write the bug as three lines:** the steps you took, what you expected, what happened. Add a screenshot if you can.
2. **Make it happen on demand.** If you cannot repeat it, nobody can fix it.
3. **Look at the state before and after one click.** It is the most useful single fact about a bug.
4. **Name the link:** click to state, the state itself, or state to screen.
5. **Name one cause**, in one sentence: "the click handler returns early for a shopper who has not signed in".
6. **Fix only that cause, and write a test that fails first.** A test is a small program that clicks and checks. It fails before the fix and passes after.
7. **Run all the tests and remove temporary debugging code.** Fixing one thing must not break another; [How to stop your AI coding agent from breaking working features](/blog/stop-your-ai-agent-from-breaking-working-features) covers that.

<BlogVisual id="debug.checklist" />

Other guides to AI-built apps give the same core advice: reproduce the bug, collect evidence, change one thing, verify. SiteGround's guide does it well, and asks you to capture the browser console and network output ([SiteGround Academy](https://www.siteground.com/academy/ai-built-app-debugging)); we read it for what it tells a beginner to collect. The console shows errors and requests. It does not show what the app remembered, which is step 3.

## Which tool shows your agent the state?

Rocket State's MCP server lets a coding agent read the state of a running app. MCP (Model Context Protocol) is the standard way an AI tool connects to other programs. The server runs on your computer, your agent asks it questions, and your app reports its state to it while you develop.

Your state stays where it is. A reporter is a small piece of code, supplied by Rocket State, that you wrap around one store: each time the store changes, it sends a copy of what the store holds to the server, under a name you choose. Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query and React's own `useState` and `useReducer` each have one ([every library](/libraries/)). An adapter is the reporter for one library.

<BlogVisual id="debug.flow" />

The agent works in two calls around an action. First `status`, which returns a bookmark for "now". Then the action happens (you click, or a browser tool the agent drives does). Then `wait_for_event` with that bookmark, which returns what changed since, each value before and after ([the loop and the tools](/agent/loop)). The tools that read state do not change your app; the server marks them read-only.

## Worked example: why does "Add to cart" do nothing?

The example is Orbit Supply, a small shop: React, with the cart in a Zustand store. The symptom: a shopper who has not signed in clicks "Add Fuel cell to cart", and nothing happens. The full example is in the repository; we ran it on React <Fact name="debug.react" /> and Zustand <Fact name="debug.zustand" />.

<RecipeSource path="blog/debugging-vibe-coded-applications" />

### Step 1: turn reporting on, in development only

Wrap the store with the reporter. This is the whole change to the store:

<<< @/../recipes/blog/debugging-vibe-coded-applications/cartStore.ts#store

`identify: 'Cart'` is the label: the name your agent uses for this store. Then switch the session on once, in the app's entry file, behind a development check so a production build carries no session and no sender. The reporter around the store does nothing until a session is on; to leave it out of production as well, put it behind the same check ([out of your production build](/agent/production)):

<<< @/../recipes/blog/debugging-vibe-coded-applications/devtools.ts#enable

Last, connect your agent to the server. In Claude Code:

```bash
claude mcp add rocket-state -- npx rocket-state mcp
```

Cursor, Codex and other clients take the same command ([connect your agent](/agent/connect)). The package is in alpha: pin the version you try.

### Step 2: watch one click

A script made the calls below, not a model: it called the tools the way an agent does and clicked the real button in a simulated browser page. With a real agent, a browser tool or you does the click. We trimmed the server's answers to the fields that matter and removed nothing else.

<<< @/.vitepress/theme/blog/articles/debugging-vibe-coded-applications/captured/transcript-before.txt

<BlogVisual id="debug.click" />

The store shows `eventsHeld` at <Fact name="debug.eventsHeld" /> before anyone clicked because a store is reported once as soon as it is connected: that event is the starting cart, and the bookmark comes after it. Read the rest as the three links. `connected` is true, so the app is reporting. No event arrived after the click, and the cart still holds nothing. The click never reached the state, so the fault is in the first link. The state needs no fix and neither does the screen.

### Step 3: find the one cause

Evidence names the link; the code names the cause. With the fault pinned to the click handler, we read it:

<<< @/../recipes/blog/debugging-vibe-coded-applications/Shop.before.tsx#handler

For a shopper who has not signed in, the handler returns on its first line. The sign-in check belongs on the Pay button, which already has one. Finding the cause took one question to the state and one read of the handler, not a rewrite.

### Step 4: fix it, with a test that fails first

The test clicks the button as a signed-out shopper and checks the cart panel. Before the fix, it fails and the other test passes:

<<< @/.vitepress/theme/blog/articles/debugging-vibe-coded-applications/captured/test-before-fix.txt

The fix deletes one line:

```diff
 <button
   onClick={() => {
-    if (!signedIn) return;
     cartStore.getState().add(product);
```

<<< @/.vitepress/theme/blog/articles/debugging-vibe-coded-applications/captured/test-after-fix.txt

We then ran the same click again against the fixed app. An event arrived, `zustand/Cart`, with `Cart.items[0]` added and `Cart.total` going from <Fact name="debug.totalBefore" /> to <Fact name="debug.totalAfter" />, and the screen read <Fact name="debug.badgeFixed" /> and <Fact name="debug.panelFixed" />. The checklist's step 7 (run everything, remove debug code) closes the loop.

<BlogVisual id="debug.fixed" />

## What does the other side of the fork look like?

When an event does arrive, the next question is whether the state it shows is right. These are real results from small variations of the same shop.

**The state is right, the screen is old.** A Redux reducer (a function that takes the old state and an action and returns the new state) pushed onto the existing list instead of making a new one. The screen stayed at <Fact name="debug.reduxScreen" />. The event holds the content and a mark:

<<< @/.vitepress/theme/blog/articles/debugging-vibe-coded-applications/captured/redux-event.txt

`changedInPlace` means the state's contents changed, but the store was handed the same object it already had, so parts of the app that compare old against new saw no change ([what the agent reads](/agent/events#changed-in-place)). In plain words: in our runs, editing the old list did not move the screen, and, in the React example below, handing over a new copy did.

**The state changed to a wrong value.** The price arrived as text (`"40"`, not `40`), so the total became <Fact name="debug.textPriceScreen" />. The event shows it, because JSON puts quotes around text:

<<< @/.vitepress/theme/blog/articles/debugging-vibe-coded-applications/captured/text-price-change.txt

**The same edit-in-place mistake in React's own state.** `items.push('fuel-cell'); setItems(items)` hands React the list it already had, so React does nothing. As with the signed-out click, the wait times out with no event, and the screen says <Fact name="debug.useStateScreen" />. The copy-then-set version, `setItems([...items, 'fuel-cell'])`, reports an event with `"origin"` set to <Fact name="debug.copiedOrigin" />, the component that made the change (on React 19.1 and later, in development). Two causes can give the same empty result, so read the code after reading the evidence. An event is evidence, not a verdict, and a missing one can also mean a setting or timing ([when something does not show up](/agent/troubleshooting)).

## What if my app's stack is not supported?

You have three fallbacks, from most to least tooling.

**A store of your own.** If your state has a way to listen and a way to read the current value, one call reports it. Some projects carry a small store written by hand:

<<< @/../recipes/blog/debugging-vibe-coded-applications/capture/symptoms.tsx#own-store

In our run this produced an event of type <Fact name="debug.ownStoreType" /> with the change <Fact name="debug.ownStorePath" /> ([any other store](/agent/any-store)). A click that leaves the app without changing state, such as a hand-over to a payment page, is reported with `broadcast('checkout started', { items: 1 }, 'PayButton')`, which arrived as <Fact name="debug.broadcastType" /> with its origin ([events of your own](/agent/broadcast)).

**No tool at all.** Print the state yourself at the moment of the click, then paste the lines to your agent:

```ts
console.log('cart before', cartStore.getState());
cartStore.getState().add(product);
console.log('cart after', cartStore.getState());
```

Open the browser console, click once, and copy both lines. That is step 3 by hand. It answers the same question; remove the prints when you are done.

**State that lives somewhere else** (a database, or a server written in another language). Look at what the app sent and received, and give those values to the agent.

## Which prompts can I copy?

The tool calls in this guide were made by a script; the prompts below are the ones to give your agent. Fill in the brackets. The first asks for a diagnosis before any edit:

```text
Bug. Steps: [the steps]. Expected: [this]. Actual: [this].
Before you change any code: call status, repeat the steps in the app, then
call wait_for_event with detail "changes". Tell me which is true:
(a) the click did not change any state,
(b) the state changed to a wrong value (give the value before and after),
(c) the state is right but the screen is wrong.
Do not edit anything until you have told me.
```

The second asks for a small, checked fix:

```text
Fix only that one cause, with the fewest lines you can. First write a test
that fails because of this bug. Show me it failing, make the change, show me
it passing, and run the whole test suite. Then list what you changed.
```

The third works when no tool is connected:

```text
Add a temporary console.log of [the store] right before and right after
[the handler] runs. Then wait for the output of one click before changing
anything else. Remove the logging when we are done.
```

## Where does it fit, and what does it leave to you?

- **It gives evidence; you and your tests decide.** An event shows what the click did, and the code and the tests show which line to change.
- **It runs in development.** Behind the `NODE_ENV` check a production build carries none of the session ([out of your production build](/agent/production)). It sends to your own machine, <Fact name="debug.host" />, and the server keeps what it receives in memory, not on disk.
- **Secrets stay in the app, by name.** The value under a key such as `password` or `accessToken` is replaced by `{ "__type": "Redacted" }` before it leaves the page. A secret under another name, or inside a longer string, is sent as it is, and what your agent reads may reach the company that runs the model ([what never leaves the page](/agent/redaction)). Test with made-up values.
- **What an event names depends on the library.** A Redux store names the action that changed it, and a Zustand store names it when you give each write a name; with no name, the event still shows every changed path. Rocket State's own engine also names the pods that woke each reaction, and gives an origin to every write you name.
- **It sits beside the other tools.** Browser consoles, network panels, error trackers and tests answer their questions; Rocket State adds the one this guide is about: what the app remembered.
- **It fits where a console print is not enough.** For a small app a console print answers step 3; the reporter and the server answer it for every bug after, without editing the code. The checklist works with either.

## What should you do next?

Open your own bug and write it as the three lines from step 1. Then pick a way to see the state before and after one click: a console print today, or the reporter and the server for every bug after. For the second, [give your agent your state](/agent/) walks through setup. To make the next app easier to debug from the start, read [How to build AI-friendly applications from day one](/blog/build-ai-friendly-applications-from-day-one); for what happens as an AI-built app grows, [Why vibe-coded apps become harder to maintain as they grow](/blog/why-vibe-coded-apps-get-harder-to-maintain).
