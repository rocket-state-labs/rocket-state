# The same real session after the one-line fix (captures/06/app-after)

Same page, rebuilt from app-after (the `add` action now prices the cart with the coupon), reloaded
in Claude Code's built-in browser; a new session started when the page loaded. Same three clicks,
made and read by the same Claude Code session. Results pasted as returned.

> rocket-state: status {}

{"running":true,"url":"http://127.0.0.1:7717","appsReportTo":"http://127.0.0.1:7717/events","connected":true,"app":"Orbit Supply","sessionStarted":"2026-12-12T03:56:28.921Z","lastReportReceived":"2026-12-12T03:56:28.924Z","cursor":"34899395449-34899395411093","eventsHeld":1,"eventLimit":100,"eventsDroppedOverLimit":0,"eventsNeverReceived":0,"unchangedReportsNotStored":0,"errorEvents":0,"labels":[{"label":"Cart","source":"zustand","events":1,"msSinceLastChange":2046}],"labelledPods":["Cart"]}

> browser: left_click button "Add fuel cell"
> rocket-state: wait_for_event {"since":"34899395449-34899395411093","detail":"changes","settleMs":300}

{"events":[{"id":34899395411094,"msSinceSessionStart":5441,"type":"zustand/Cart","action":{"type":"cart/add"},"changes":[{"path":"Cart.items[0]","after":{"id":"fuel-cell","name":"Fuel cell","priceCents":4000}},{"path":"Cart.totalCents","before":0,"after":4000}]}],"cursor":"34899395449-34899395411094","timedOut":false}

> browser: left_click button "Apply ORBIT10"
> rocket-state: wait_for_event {"since":"34899395449-34899395411094","detail":"changes","settleMs":300}

{"events":[{"id":34899395411095,"msSinceSessionStart":10135,"type":"zustand/Cart","action":{"type":"coupon/applied"},"changes":[{"path":"Cart.coupon","before":null,"after":{"code":"ORBIT10","percentOff":10}},{"path":"Cart.totalCents","before":4000,"after":3600}]}],"cursor":"34899395449-34899395411095","timedOut":false}

> browser: left_click button "Add helmet"
> rocket-state: wait_for_event {"since":"34899395449-34899395411095","detail":"changes","settleMs":300}

{"events":[{"id":34899395411096,"msSinceSessionStart":14076,"type":"zustand/Cart","action":{"type":"cart/add"},"changes":[{"path":"Cart.items[1]","after":{"id":"helmet","name":"Helmet","priceCents":2500}},{"path":"Cart.totalCents","before":3600,"after":5850}]}],"cursor":"34899395449-34899395411096","timedOut":false}

> browser: read_page

main
 button "Add fuel cell"
 button "Add helmet"
 button "Apply ORBIT10"
 generic "Items: 2"
 generic "ORBIT10 applied"
 generic "Total $58.50"
