# A recorded session: Claude Code drives this article's demo with a browser tool and a state tool

Who made the calls: a Claude Code session (desktop app). Browser calls: Claude Code's built-in
browser tools (`navigate`, `read_page`, `left_click`). State calls: the tools of the `rocket-state`
MCP server connected to that session (`npx rocket-state mcp`, default port). The two pages are
the article's demo before and after the fix (main.tsx and main-fixed.tsx), bundled with esbuild (development build, published
rocket-state 0.1.0-alpha.1) and served from 127.0.0.1:5198. A model chose and made every call;
nothing was scripted. Results are pasted as returned. `read_page` returns the page's accessibility
tree; the element references it adds (`[ref_N]`) are left out below and nothing else is changed.

## Run 1: the bug (main.tsx)

### Step 1
> browser: navigate http://127.0.0.1:5198/bug/ , then read_page

main
 heading "Orbit Supply"
 button "Add fuel cell"
 generic "Items: 0"
 label "Gift note"
  textbox "Happy launch day!"
 button "Save gift note"
 status

> rocket-state: status {}

{"running":true,"url":"http://127.0.0.1:7717","appsReportTo":"http://127.0.0.1:7717/events","connected":true,"app":"Orbit Supply","sessionStarted":"2026-12-12T04:00:13.423Z","lastReportReceived":"2026-12-12T04:00:13.427Z","cursor":"34899395450-34899395411097","eventsHeld":1,"eventLimit":100,"eventsDroppedOverLimit":0,"eventsNeverReceived":0,"unchangedReportsNotStored":0,"errorEvents":0,"labels":[{"label":"Cart","source":"zustand","events":1,"msSinceLastChange":2060}],"labelledPods":["Cart"]}

### Step 2
> browser: left_click button "Add fuel cell"
> rocket-state: wait_for_event {"since":"34899395450-34899395411097","detail":"changes","settleMs":300}

{"events":[{"id":34899395411098,"msSinceSessionStart":5021,"type":"zustand/Cart","action":{"type":"cart/add"},"changes":[{"path":"Cart.items[0]","after":"fuel-cell"}]}],"cursor":"34899395450-34899395411098","timedOut":false}

> browser: read_page

main
 heading "Orbit Supply"
 button "Add fuel cell"
 generic "Items: 1"
 label "Gift note"
  textbox "Happy launch day!"
 button "Save gift note"
 status

### Step 3
> browser: left_click button "Save gift note", then read_page

main
 heading "Orbit Supply"
 button "Add fuel cell"
 generic "Items: 1"
 label "Gift note"
  textbox "Happy launch day!"
 button "Save gift note"
 status "Gift note saved"

> rocket-state: wait_for_event {"since":"34899395450-34899395411098","detail":"changes","timeoutMs":2000}

{"events":[],"cursor":"34899395450-34899395411098","timedOut":true}

### Step 4
> rocket-state: get_state {"path":"Cart"}

{"cursor":"34899395450-34899395411098","path":"Cart","state":{"items":["fuel-cell"],"giftNote":"","add":{"__type":"Function","value":"add"},"setGiftNote":{"__type":"Function","value":"setGiftNote"}}}

The model's reading, in its words: the page says "Gift note saved", and the browser tool has no
way to doubt it. No event followed the click, and the store still holds an empty `giftNote`. The
earlier click on "Add fuel cell" did produce an event, so the session is connected and the store
reports: the save never reached the state. The code to open is whatever "Save gift note" calls
before it shows its message.

## Run 2: the fix (main-fixed.tsx)

A note on this run: the first `status` after loading the fixed page answered
`"connected":false` with the hint "No app has reported to this server yet ... Reload the page if
the server was started after the app." (the session's server had started again between the two
runs). The page was reloaded, as the hint says, and the run below is after that reload.

### Step 5
> browser: navigate http://127.0.0.1:5198/fixed/ , then read_page

main
 heading "Orbit Supply"
 button "Add fuel cell"
 generic "Items: 0"
 label "Gift note"
  textbox "Happy launch day!"
 button "Save gift note"
 status

> rocket-state: status {}

{"running":true,"url":"http://127.0.0.1:7717","appsReportTo":"http://127.0.0.1:7717/events","connected":true,"app":"Orbit Supply","sessionStarted":"2026-12-12T04:00:36.005Z","lastReportReceived":"2026-12-12T04:00:36.010Z","cursor":"68098512198-68098512197001","eventsHeld":1,"eventLimit":100,"eventsDroppedOverLimit":0,"eventsNeverReceived":0,"unchangedReportsNotStored":0,"errorEvents":0,"labels":[{"label":"Cart","source":"zustand","events":1,"msSinceLastChange":2044}],"labelledPods":["Cart"]}

### Step 6
> browser: left_click button "Add fuel cell"
> rocket-state: wait_for_event {"since":"68098512198-68098512197001","detail":"changes","settleMs":300}

{"events":[{"id":68098512197002,"msSinceSessionStart":5485,"type":"zustand/Cart","action":{"type":"cart/add"},"changes":[{"path":"Cart.items[0]","after":"fuel-cell"}]}],"cursor":"68098512198-68098512197002","timedOut":false}

### Step 7
> browser: left_click button "Save gift note", then read_page

main
 heading "Orbit Supply"
 button "Add fuel cell"
 generic "Items: 1"
 label "Gift note"
  textbox "Happy launch day!"
 button "Save gift note"
 status "Gift note saved"

> rocket-state: wait_for_event {"since":"68098512198-68098512197002","detail":"changes","settleMs":300}

{"events":[{"id":68098512197003,"msSinceSessionStart":9161,"type":"zustand/Cart","action":{"type":"giftNote/set"},"changes":[{"path":"Cart.giftNote","before":"","after":"Happy launch day!"}]}],"cursor":"68098512198-68098512197003","timedOut":false}

### Step 8
> rocket-state: get_state {"path":"Cart"}

{"cursor":"68098512198-68098512197003","path":"Cart","state":{"items":["fuel-cell"],"giftNote":"Happy launch day!","add":{"__type":"Function","value":"add"},"setGiftNote":{"__type":"Function","value":"setGiftNote"}}}

