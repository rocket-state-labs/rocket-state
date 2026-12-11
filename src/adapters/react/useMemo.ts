import * as React from 'react';
import type { ReportedHookOptions } from './hookOptions';
import { useCommittedReport } from './useCommittedReport';

/**
 * React's `useMemo`, which also reports the value it remembers to the MCP session
 * (`npx rocket-state mcp`), as state, when it is given a label:
 * `const total = useMemo(() => sum(items), [items], { identify: 'Cart total' })`.
 *
 * `factory` is called exactly when React calls it, and the value returned is React's.
 * The value is reported when it is first committed and whenever a new one is. Without
 * the label it is React's hook and reports nothing; give the label on every render of a
 * component or on none. `dependencies` may be `undefined`, as React 16.8 to 18 allow:
 * the value is then made again on every render.
 *
 * Inside a hidden `<Activity>` (React 19.2), which cleans effects up, it reports as if
 * unmounted: the server keeps the last value shown, a session that starts meanwhile is not
 * told of it, and on reveal the value shown then is reported, with no action.
 */
export function useMemo<Value>(
  factory: () => Value,
  dependencies: ReadonlyArray<unknown> | undefined,
  options?: ReportedHookOptions,
): Value {
  // (React 19's types require the list, which React itself has never done)
  const value = React.useMemo(factory, dependencies as ReadonlyArray<unknown>);
  if (options !== undefined) {
    useCommittedReport('useMemo', options.identify, value);
  }
  return value;
}
