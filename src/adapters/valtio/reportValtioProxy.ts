// (`valtio/vanilla`, not `valtio`: it loads no React. Both functions are there from Valtio 1.0 on)
import { snapshot, subscribe } from 'valtio/vanilla';
import { reportValtioProxyWith, type ReportValtioProxyOptions } from './reportValtioProxyWith';

/**
 * Reports what a Valtio `proxy()` state holds, and every change of it, to the MCP
 * session that is on: `reportValtioProxy(cart, { identify: 'Cart' })`. Returns the
 * function that ends it.
 *
 * It does nothing until a session is on (`rocketStateMcp.enable()`, or
 * `rocketStateReduxDevTools.enable({ mcp })` in an app that has pods as well), and it
 * never throws into the app. What is reported is Valtio's `snapshot()`: nested objects
 * and arrays as plain data, a getter as the value it gives, a `proxyMap()` or a
 * `proxySet()` as a `Map` or a `Set` (as `{}` on Valtio 1.2.9 to 1.7.2, whose own JSON
 * of them is that). A `ref()` value is written as it is when a change
 * is reported: Valtio announces no change made inside it. A promise is written as a
 * promise (`{ __type: 'Promise' }`) with Valtio 2, which keeps it in the snapshot as it is
 * and announces nothing as it settles. Valtio 1 announces a change as it settles: the promise is left out while it
 * is pending and after it was rejected, and is written as the value it was fulfilled
 * with (but on Valtio 1.7.3 to 1.10.0, whose snapshot hides that value from JSON, it
 * stays left out). Valtio names no action for a change, so the server shows what
 * changed and not who asked for it.
 *
 * Changes are reported as Valtio tells a component of them: once per turn, after every
 * mutation made in it. Three writes in one click are one event, and `items.push(item)`,
 * which sets an item and the length, is one event too.
 *
 * It works with Valtio 1.0.0 and later. (Node cannot `import` Valtio 1.0.7 to 1.2.0 at
 * all, adapter or not: their ES module build asks a CommonJS dependency for named
 * exports. A bundler, or `require`, loads them.)
 */
export function reportValtioProxy(
  proxyObject: object,
  options: ReportValtioProxyOptions,
): () => void {
  return reportValtioProxyWith(snapshot, subscribe, proxyObject, options);
}
