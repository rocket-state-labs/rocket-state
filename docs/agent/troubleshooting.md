---
title: When something does not show up
description: No event after a click, a label missing from status, a value that looks wrong - what each means, read from status and the events, and what to change.
---

# When something does not show up

<p class="lede">Every answer the server gives can be explained by another answer it gives. Start with status: it tells "nothing happened" apart from "the server is stopped", "no app is connected" and "that label is filtered out".</p>

<AgentFlow flow="missing" />

## No app is connected {#not-connected}

`status` says `connected: false`.

| Cause | Fix |
| :-- | :-- |
| No session is on | `rocketStateMcp.enable()`, or `enable({ mcp })` in an app with pods, ran in this build: [Turn a session on](/agent/session) |
| The app and the server name different ports | Give both the same: `enable({ mcp: { port } })` and `npx rocket-state mcp --port` |
| The app runs on a phone or an emulator | Give the app your computer's address: [the table](/agent/session#server) |
| The page is served from a host that is not local | `status` lists it under `refusedReportsFrom`: start the server with `--allow-origin <that origin>` |
| The server is stopped | `running: false`: `start_server`, or start the command again |

## A label is missing {#missing-label}

The app is connected, and `labels` does not list the store or pod you need.

- **A store is listed as soon as it is connected.** If it is not there, its adapter's call did not run in this build.
- **A pod is listed after its first write**, not when it is created. Write to it once.
- **Only what has a label is reported.** A pod needs `{ identify }`; a React hook of `rocket-state/adapters/react` needs `{ identify }` as its last argument.
- **The session's `only` or `except` leaves it out.** `status` shows the filters in force (`onlyReporting`, `notReporting`).
- **The label ended.** It is listed with `ended`: the component that reported it unmounted, or its report was stopped.

## No event followed the action {#no-event}

`wait_for_event` timed out.

- **`notMatching` is in the result.** Events arrived that the call's filters left out: the app did act. Widen the filters.
- **The action changes no state.** A hand-over to a payment page leaves nothing to report. Have the app say so with [`broadcast()`](/agent/broadcast).
- **The state was changed in place.** A store whose objects are mutated where the library expects a new one reports nothing new, and its subscribers saw nothing either. With Redux the event is marked [`changedInPlace`](/agent/events#changed-in-place).
- **The field is not observed.** A MobX field that is not observable, or a Recoil selector, changes without a report.
- **Another instance of the store took it.** A store made twice (StrictMode, hot reload, a store per request) reports under one label; the server shows the one that changed last, and a warning in development says so.
- **Something threw.** `status` says `errorEvents`: read the newest with `get_event`, and report what nothing catches with [`reportErrors()`](/agent/errors).

## The state is right, the screen is not {#rendering}

Then the fault is in rendering: the store holds the right value and the component that shows it did not render it. The agent knows where to look without a single log line. With pods, look for a `.get()` in a component body that is not inside `usePodValue`, `<Satellite>` or a `<Satellite.Each>` row.

## Values that look wrong {#values}

| You see | It means |
| :-- | :-- |
| `{ "__type": "Redacted" }` | The app kept the value, by the name of its key. No fault: [the rules](/agent/redaction#defaultredactedkeys) |
| `{ "__type": "Unserializable" }` | The value cannot be read at all: a getter that throws, or a revoked `Proxy` such as a finished Immer draft kept by mistake. Usually the bug |
| `{ "__type": "Undefined" }` | The label holds `undefined`, told from `null` |
| `"… (+2980 more items)"`, `"{object with 5 keys}"` | The result was cut to fit. Ask for that part with `path`, or with more `depth` |
| `outline` in place of `state` | The whole state is too large to show. Read parts with `paths`, or find a value with `find_in_state` |
| `(not reported)` in `triggeredBy` | A pod that woke a reaction is left out by `only` or `except` |
| A path that holds the whole label, with no `before` | The label's first report. Act again for a clean before and after |
| `notHeld` on a page of events | Events dropped over `lru`, or reports that never arrived while no server listened |

## Two apps, one server {#two-apps}

One server shows one app. A second app that reports to the same port takes it over, and what the first one sent is forgotten. A reload starts a new session too: an old cursor returns everything of the new one, and an old `id` finds nothing. To watch a browser and the server behind it together, run two servers on two ports: [On a server, on a phone](/agent/session#server).

<p class="next">Next <a href="/libraries/">Find your library</a></p>
