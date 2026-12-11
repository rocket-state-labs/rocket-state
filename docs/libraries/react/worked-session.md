---
title: A message shown twice, found by an agent step by step
description: A worked session in which a coding agent finds why a chat message sent with useOptimistic shows twice for a moment, with status, wait_for_event and get_event, fixes the transition and checks the fix.
---

# A message shown twice, found step by step

<p class="lede">A bug that lasts a third of a second: send a message, and for a moment it is in the thread twice. A screenshot catches it once in ten tries and explains nothing. Here is the whole session an agent ran to find it, tool by tool, with what each tool returned for the real app.</p>

The chat shows a message at once with `useOptimistic`, while it is saved, and keeps the saved thread in a `useState`:

```tsx
import React from 'react';
import { useOptimistic, useState } from 'rocket-state/adapters/react';

declare function saveMessage(text: string): Promise<void>;
declare function clearDraft(): Promise<void>;

function SendButton({ onSend }: { onSend: () => void }) {
  return <button onClick={onSend}>Send</button>;
}

export function Chat() {
  const [messages, setMessages] = useState(['Ready for launch?'], { identify: 'Messages' });
  const [shownMessages, addShown] = useOptimistic(
    messages,
    (list: string[], text: string) => [...list, `${text} (sending)`],
    { identify: 'Messages shown' },
  );
  function send(text: string) {
    React.startTransition(async () => {
      addShown(text);
      await saveMessage(text);
      setMessages((saved) => [...saved, text]);
      await clearDraft();
    });
  }
  return (
    <>
      <ul>
        {shownMessages.map((message, index) => (
          <li key={index}>{message}</li>
        ))}
      </ul>
      <SendButton onSend={() => send('Go for launch')} />
    </>
  );
}
```

Both hooks report, the session is on in development, and the agent has the server. What follows is the session.

<HubSession>
<HubStep who="you" call="The prompt">

"When I send a message, it shows up twice for a moment. Find out why, and fix it."

</HubStep>
<HubStep who="rocket-state" call="status">

The agent's first call: is the app connected, what does it report, and where is now. It keeps the `cursor`.

```json
{
  "running": true,
  "url": "http://127.0.0.1:56799",
  "appsReportTo": "http://127.0.0.1:56799/events",
  "connected": true,
  "app": "Orbit Supply",
  "sessionStarted": "2026-12-11T18:54:51.678Z",
  "lastReportReceived": "2026-12-11T18:54:51.696Z",
  "cursor": "44246397055-44246397054002",
  "eventsHeld": 2,
  "eventLimit": 100,
  "eventsDroppedOverLimit": 0,
  "eventsNeverReceived": 0,
  "unchangedReportsNotStored": 0,
  "errorEvents": 0,
  "labels": [
    {
      "label": "Messages",
      "source": "useState",
      "events": 1,
      "msSinceLastChange": 37
    },
    {
      "label": "Messages shown",
      "source": "useOptimistic",
      "events": 1,
      "msSinceLastChange": 37
    }
  ],
  "labelledPods": [
    "Messages",
    "Messages shown"
  ]
}
```

</HubStep>
<HubStep who="browser" call="click" detail='"Send"'>

It sends a message, as a person does, and the server answers a moment later.

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "44246397055-44246397054002", settleMs: 200'>

Everything that happened since the cursor, collected until 200 ms passed with nothing new: the send, the save and the end of the action come back in one call.

```json
{
  "events": [
    {
      "id": 44246397054003,
      "msSinceSessionStart": 61,
      "type": "useOptimistic/Messages shown",
      "origin": "SendButton",
      "action": "Go for launch",
      "changed": [
        "Messages shown.state[1]",
        "Messages shown.isOptimistic"
      ]
    },
    {
      "id": 44246397054004,
      "msSinceSessionStart": 561,
      "type": "useState/Messages",
      "changed": [
        "Messages[1]"
      ]
    },
    {
      "id": 44246397054005,
      "msSinceSessionStart": 561,
      "type": "useOptimistic/Messages shown",
      "changed": [
        "Messages shown.state[1]"
      ]
    },
    {
      "id": 44246397054006,
      "msSinceSessionStart": 864,
      "type": "useOptimistic/Messages shown",
      "origin": "settled",
      "changed": [
        "Messages shown.state[2]",
        "Messages shown.isOptimistic"
      ]
    }
  ],
  "cursor": "44246397055-44246397054006",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="What the events say">

Four commits. At 61 ms `SendButton` added the message optimistically. At 561 ms the saved thread changed, `Messages[1]`, and in the same commit the shown list changed at `state[1]`, with no setter call and no `settled`: the update was still pending. The optimistic state ended only at 864 ms, `settled`, changing `state[2]`. For 300 ms the list had three entries. The event at 561 ms says which.

</HubStep>
<HubStep who="rocket-state" call="get_event" detail='id: 44246397054005, include: "value"'>

The event in full, with the value the screen showed after it:

```json
{
  "id": 44246397054005,
  "msSinceSessionStart": 561,
  "type": "useOptimistic/Messages shown",
  "changes": [
    {
      "path": "Messages shown.state[1]",
      "after": "Go for launch",
      "inserted": true
    }
  ],
  "value": {
    "state": [
      "Ready for launch?",
      "Go for launch",
      "Go for launch (sending)"
    ],
    "isOptimistic": true
  }
}
```

</HubStep>
<HubStep who="agent" call="The cause">

The saved message was inserted before the one still marked as sending: React applied the pending optimistic update on top of the new `messages`. `setMessages` runs after an `await`, where it is no longer part of the transition, so React committed it at once, while the action went on to `clearDraft()`. Marked as part of the transition, it commits with the end of the action, when React drops the optimistic message.

</HubStep>
<HubStep who="editor" call="edit" detail="src/Chat.tsx">

The update after the `await` is marked as part of the transition again, as React's documentation says it must be:

```tsx
import React from 'react';
import { useOptimistic, useState } from 'rocket-state/adapters/react';

declare function saveMessage(text: string): Promise<void>;
declare function clearDraft(): Promise<void>;

function SendButton({ onSend }: { onSend: () => void }) {
  return <button onClick={onSend}>Send</button>;
}

export function Chat() {
  const [messages, setMessages] = useState(['Ready for launch?'], { identify: 'Messages' });
  const [shownMessages, addShown] = useOptimistic(
    messages,
    (list: string[], text: string) => [...list, `${text} (sending)`],
    { identify: 'Messages shown' },
  );
  function send(text: string) {
    React.startTransition(async () => {
      addShown(text);
      await saveMessage(text);
      // After an `await`, the update must be marked as part of the transition again
      React.startTransition(() => setMessages((saved) => [...saved, text]));
      await clearDraft();
    });
  }
  return (
    <>
      <ul>
        {shownMessages.map((message, index) => (
          <li key={index}>{message}</li>
        ))}
      </ul>
      <SendButton onSend={() => send('Go for launch')} />
    </>
  );
}
```

</HubStep>
<HubStep who="rocket-state" call="wait_for_event" detail='since: "44246397056-44246397054010", detail: "changes"'>

After the reload (a new session, whose events the server numbers on from the last), the same message, with what each commit changed:

```json
{
  "events": [
    {
      "id": 44246397054011,
      "msSinceSessionStart": 55,
      "type": "useOptimistic/Messages shown",
      "origin": "SendButton",
      "action": "Go for launch",
      "changes": [
        {
          "path": "Messages shown.state[1]",
          "after": "Go for launch (sending)"
        },
        {
          "path": "Messages shown.isOptimistic",
          "before": false,
          "after": true
        }
      ]
    },
    {
      "id": 44246397054012,
      "msSinceSessionStart": 855,
      "type": "useState/Messages",
      "changes": [
        {
          "path": "Messages[1]",
          "after": "Go for launch"
        }
      ]
    },
    {
      "id": 44246397054013,
      "msSinceSessionStart": 855,
      "type": "useOptimistic/Messages shown",
      "origin": "settled",
      "changes": [
        {
          "path": "Messages shown.state[1]",
          "before": "Go for launch (sending)",
          "after": "Go for launch"
        },
        {
          "path": "Messages shown.isOptimistic",
          "before": true,
          "after": false
        }
      ]
    }
  ],
  "cursor": "44246397056-44246397054013",
  "timedOut": false
}
```

</HubStep>
<HubStep who="agent" call="The answer">

The message showed twice because the saved thread was committed while the optimistic update was still pending: `setMessages` after the `await` was outside the transition. It is marked as part of the transition now. Checked: the saved message and the end of the optimistic state are one commit, 855 ms in, and `settled` changes `state[1]` from "Go for launch (sending)" to "Go for launch" in place. The list never holds three entries.

</HubStep>
</HubSession>

## What made it quick {#why-it-worked}

- **Commits, in order, with their time.** The bug lived between two commits 300 ms apart; `msSinceSessionStart` put the saved thread at 561 ms and the end of the update at 864 ms.
- **`settled` on the commit React made by itself.** An optimistic state that ends has no setter call to name; `settled` marks it, and its absence at 561 ms said the update was still on.
- **`include: "value"`** on one event: the list the screen showed for those 300 ms, three entries.
- **No origin where none is true.** The saved thread's change has none: it was set after an `await`, which is the very thing the agent had to find.

The same loop finds the bugs of the other pages: an [action no case handles](/libraries/react/#drawer), a [transition overtaken](/libraries/react/lifecycle#transitions), a [value made anew in every render](/libraries/react/use-report#unchanged-repeats). Every tool, in full: [the MCP server's reference](/reference/mcp#tools).

<p class="next">Next <a href="/libraries/react/reference">rocket-state/adapters/react</a></p>
