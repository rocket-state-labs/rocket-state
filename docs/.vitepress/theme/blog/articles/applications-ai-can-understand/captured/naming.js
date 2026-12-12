// the session
rocketStateMcp.enable({ name: 'Orbit Supply checkout', port, redact });
// a middleware: a hook in the Redux store's pipeline
middleware: (defaults) => defaults().concat(reduxReporter({ identify: 'Cart' })),
// a middleware around the Zustand state creator
zustandReporter({ identify: 'Account' })((set) => ({
reportQueryClient(queryClient, { identify: 'Queries', trackCalls: true });
// the XState actor's inspect option
inspect: xstateInspector({ identify: 'Checkout' }),
// PAY needs the quote
shipping: { on: { PAY: { guard: 'quoteReady', target: 'payment' } } },
broadcast('payment handed to provider', { total, cardNumber }, 'CheckoutMachine');
