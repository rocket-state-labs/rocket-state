// (`valtio/vanilla`, not `valtio`: it loads no React. Both functions are there from Valtio 1.0 on)
import { snapshot, subscribe } from 'valtio/vanilla';
import { reportValtioProxyWith, type ReportValtioProxyOptions } from './reportValtioProxyWith';

/**
 * Reports what a Valtio `proxy()` state holds, and every change of it, to the MCP
 * session that is on: `reportValtioProxy(cart, { identify: 'Cart' })`. Returns the
 * function that ends it: while a session is on, the server is told the label ended.
 * Report the proxy made with `proxy()`, not one inside it:
 * `reportValtioProxy(state.items)` hears nothing more once `state.items = []` puts
 * another proxy there.
 *
 * It does nothing until a session is on (`rocketStateMcp.enable()`, or
 * `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods as well), and it
 * never throws into the app. What is reported is Valtio's `snapshot()`, or what
 * `select` makes of it (`select: (snapshot) => ({ value: snapshot.value })`): nested
 * objects and arrays as plain data, a getter of an object as the value it gives (a
 * getter of a class is on its prototype, and is not reported: `select` can read it),
 * a `proxyMap()` or a `proxySet()` as a `Map` or a `Set` (as `{}` on Valtio 1.2.9 to
 * 1.7.2, whose own JSON of them is that). A getter of the state that throws makes
 * Valtio's `snapshot()` throw, and that report is not made; one that throws in what
 * `select` returns, or in a plain object inside a `ref()`, is written
 * `{ getterThrew: error }`, and the rest is reported.
 * A `ref()` value, and a `Map`, a `Set` or a `Date` of the language, is written as it is
 * when a change is reported: Valtio announces no change made inside one (`select` can
 * leave out a `ref()` of a DOM node or of a large object).
 *
 * A promise: Valtio 2 keeps it in the snapshot as it is, and announces nothing as it
 * settles. It is written as a promise (`{ __type: 'Promise' }`) while it is pending; while
 * a session is on, a handler is attached to each promise reported, which reports the
 * state again as it settles, with the value it was fulfilled with or
 * `{ promiseRejectedWith: reason }` in its place (and so a rejection is handled: the app
 * is not told of it as unhandled). Valtio 1 announces a change as it settles: the promise
 * is left out while it is pending, and once it settled is written as the value it was
 * fulfilled with, or on Valtio 1.10.1 to 1.13.2 as `{ promiseRejectedWith: reason }` once
 * it was rejected. Before 1.10.1 a rejected promise is left out, and on 1.7.3 to 1.10.0,
 * whose snapshot keeps a promise out of JSON, a fulfilled one is left out too.
 *
 * Changes are reported once per turn, after every mutation made in it: three writes in
 * one click are one event, and `items.push(item)`, which sets an item and the length, is
 * one event too. The adapter waits for the end of the turn itself, so this holds however
 * often Valtio calls it (Valtio 1 and 2 call once, after the turn).
 *
 * Valtio names no cause for a change, so a change is reported with no action: the server
 * shows which paths it changed, and the values before and after.
 *
 * It works with Valtio 1.0.0 and later. (Node cannot `import` Valtio 1.1.1 to 1.2.0 at
 * all, adapter or not: their ES module build asks a CommonJS dependency for named
 * exports. A bundler, or `require`, loads them.)
 */
export function reportValtioProxy<State extends object>(
  proxyObject: State,
  options: ReportValtioProxyOptions<State>,
): () => void {
  return reportValtioProxyWith(snapshot, subscribe, proxyObject, options);
}
