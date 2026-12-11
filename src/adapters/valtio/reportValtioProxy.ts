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
 * `proxySet()` as a `Map` or a `Set`. A `ref()` value is written as it is when a change
 * is reported: Valtio announces no change made inside it. A promise is written as a
 * promise (`{ __type: 'Promise' }`) with Valtio 2, which keeps it in the snapshot as it is. Valtio 1 puts the value it
 * settled with there, and reports a change as it settles; until then its snapshot
 * cannot be read, and the state is written as `Unserializable`. Valtio names no action
 * for a change, so the server shows what changed and not who asked for it.
 *
 * Changes are reported as Valtio tells a component of them: once per turn, after every
 * mutation made in it. Three writes in one click are one event, and `items.push(item)`,
 * which sets an item and the length, is one event too.
 */
export function reportValtioProxy(
  proxyObject: object,
  options: ReportValtioProxyOptions,
): () => void {
  return reportValtioProxyWith(snapshot, subscribe, proxyObject, options);
}
