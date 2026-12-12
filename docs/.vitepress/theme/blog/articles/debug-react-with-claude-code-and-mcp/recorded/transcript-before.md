# A real session: Claude Code drives the tutorial's demo and reads its state

What this is. The demo of article 06 (captures/06/app-before: a Zustand cart with the reporter,
labelled "Cart") bundled for a browser (main.tsx, esbuild, development build of the published
rocket-state 0.1.0-alpha.1) and served from 127.0.0.1:5199. A Claude Code session (the coordinator of this
work, in the Claude Code desktop app) clicked the page with Claude Code's built-in browser tools and
read the state with the tools of the `rocket-state` MCP server that session has connected
(`npx rocket-state mcp`, listening on its default port). Every result below is pasted as the tool
returned it. Nothing was scripted: a model chose and made each call. 2026-12-11 (local evening).

## 1. The page, as the browser tool returns it (accessibility tree)

> browser: navigate http://127.0.0.1:5199/ , then read_page

main
 button "Add fuel cell"
 button "Add helmet"
 button "Apply ORBIT10"
 generic "Items: 0"
 generic "Total $0.00"

## 2. status (the cursor marks now)

> rocket-state: status {}

{"running":true,"url":"http://127.0.0.1:7717","appsReportTo":"http://127.0.0.1:7717/events","connected":true,"app":"Orbit Supply","sessionStarted":"2026-12-12T03:55:48.506Z","lastReportReceived":"2026-12-12T03:55:48.510Z","cursor":"34899395448-34899395411089","eventsHeld":1,"eventLimit":100,"eventsDroppedOverLimit":0,"eventsNeverReceived":0,"unchangedReportsNotStored":0,"errorEvents":0,"labels":[{"label":"Cart","source":"zustand","events":1,"msSinceLastChange":3569}],"labelledPods":["Cart"]}

## 3. Click "Add fuel cell", then wait for what it did

> browser: left_click button "Add fuel cell"
> rocket-state: wait_for_event {"since":"34899395448-34899395411089","detail":"changes","settleMs":300}

{"events":[{"id":34899395411090,"msSinceSessionStart":6805,"type":"zustand/Cart","action":{"type":"cart/add"},"changes":[{"path":"Cart.items[0]","after":{"id":"fuel-cell","name":"Fuel cell","priceCents":4000}},{"path":"Cart.totalCents","before":0,"after":4000}]}],"cursor":"34899395448-34899395411090","timedOut":false}

## 4. Click "Apply ORBIT10"

> browser: left_click button "Apply ORBIT10"
> rocket-state: wait_for_event {"since":"34899395448-34899395411090","detail":"changes","settleMs":300}

{"events":[{"id":34899395411091,"msSinceSessionStart":10283,"type":"zustand/Cart","action":{"type":"coupon/applied"},"changes":[{"path":"Cart.coupon","before":null,"after":{"code":"ORBIT10","percentOff":10}},{"path":"Cart.totalCents","before":4000,"after":3600}]}],"cursor":"34899395448-34899395411091","timedOut":false}

## 5. Click "Add helmet"

> browser: left_click button "Add helmet"
> rocket-state: wait_for_event {"since":"34899395448-34899395411091","detail":"changes","settleMs":300}

{"events":[{"id":34899395411092,"msSinceSessionStart":13173,"type":"zustand/Cart","action":{"type":"cart/add"},"changes":[{"path":"Cart.items[1]","after":{"id":"helmet","name":"Helmet","priceCents":2500}},{"path":"Cart.totalCents","before":3600,"after":6500}]}],"cursor":"34899395448-34899395411092","timedOut":false}

## 6. The page now, and the state

> browser: read_page

main
 button "Add fuel cell"
 button "Add helmet"
 button "Apply ORBIT10"
 generic "Items: 2"
 generic "ORBIT10 applied"
 generic "Total $65.00"

> rocket-state: get_state {"path":"Cart"}

{"cursor":"34899395448-34899395411092","path":"Cart","state":{"items":[{"id":"fuel-cell","name":"Fuel cell","priceCents":4000},{"id":"helmet","name":"Helmet","priceCents":2500}],"coupon":{"code":"ORBIT10","percentOff":10},"totalCents":6500,"add":{"__type":"Function","value":"add"},"applyCoupon":{"__type":"Function","value":"applyCoupon"}}}

## What the session concluded from it (the model's own reading, in its words)

The page shows "ORBIT10 applied" and "Total $65.00". The state agrees with the page: the coupon
is in the store and `totalCents` is 6500, which is 4000 + 2500 with no discount. So the screen is
not the fault; the store holds the wrong total. The event that wrote it is the second `cart/add`
(id ...092): it took `Cart.totalCents` from 3600 to 6500, while the coupon was already in the
store. The `coupon/applied` event before it priced the cart correctly (4000 to 3600). So the code
to open is the `add` action, which sets the total from the items alone.
