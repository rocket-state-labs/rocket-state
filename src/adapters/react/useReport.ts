import type { ReportedHookOptions } from './hookOptions';
import { useCommittedReport } from './useCommittedReport';

/**
 * Reports any value a component has committed to the MCP session (`npx rocket-state mcp`),
 * as state, under a label, and returns the value, so that it can wrap an expression:
 *
 * ```tsx
 * const theme = useReport(React.useContext(ThemeContext), { identify: 'Theme' });
 * const [isPending, startTransition] = React.useTransition();
 * useReport(isPending, { identify: 'Search pending' });
 * const shownQuery = useReport(React.useDeferredValue(query), { identify: 'Shown query' });
 * const cart = useReport(React.useSyncExternalStore(cartStore.subscribe, cartStore.read), {
 *   identify: 'Cart',
 * });
 * const { data } = useReport(useQuery({ queryKey: ['user', id] }), { identify: `User ${id}` });
 * ```
 *
 * For data React's own hooks hold that no drop-in of this entry covers: the value of a
 * context (also one a provider of another library owns), the `isPending` of
 * `useTransition`, a value `useDeferredValue` hands back, the snapshot
 * `useSyncExternalStore` handed over, what a data-fetching or a router hook returned, a
 * value worked out in render. Hand it data (what JSON and the wire's tags can write), not
 * a React element or a DOM node.
 *
 * The value is reported as React commits it, as the other hooks of this entry report:
 * when the component mounts, then after every commit whose value is another one than the
 * last (`Object.is`), from effects, never from a render React may throw away. A value made
 * anew in every render (an object literal, `{ ...props }`) is therefore reported after
 * every commit: wrap it in `useMemo` to report it only when it changes (the React Compiler
 * does that itself). No cause is named
 * for a change: the server shows what changed. Unmounting ends it, and inside a hidden
 * `<Activity>` (React 19.2), which cleans effects up, it reports as if unmounted: the
 * server keeps the last value shown, a session that starts meanwhile is not told of it,
 * and on reveal the value shown then is reported.
 *
 * The label is required, so this hook is called on every render or on none. Give each
 * mounted component a label of its own (`` `Row ${id}` ``): two components mounted under
 * one label both report to it, and the one that committed last is what the server holds.
 * It holds no state, never makes the component render, and calls nothing of the app's.
 * React 16.8 or later.
 */
export function useReport<Value>(value: Value, options: ReportedHookOptions): Value {
  useCommittedReport('useReport', options.identify, value);
  return value;
}

/** The props of `<Report>`: the value, and the label it is reported under. */
export interface ReportProps extends ReportedHookOptions {
  value: unknown;
}

/**
 * `useReport()` as a component, for a class component, which cannot call a hook:
 * `<Report value={this.state.filters} identify="Filters" />` reports `value` as
 * `useReport(value, { identify })` does, and renders nothing.
 */
export function Report(props: ReportProps): null {
  useReport(props.value, props);
  return null;
}
