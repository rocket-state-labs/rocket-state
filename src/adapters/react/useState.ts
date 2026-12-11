import * as React from 'react';
import type { ReportedHookOptions } from './hookOptions';
import { useCommittedReport } from './useCommittedReport';

/**
 * React's `useState`, which also reports the state it holds to the MCP session
 * (`npx rocket-state mcp`) when it is given a label:
 * `const [items, setItems] = useState<Item[]>([], { identify: 'Cart items' })`.
 *
 * It returns what React's hook returns: the state, and the same stable setter. The state
 * is reported as each commit shows it (when the component mounts, then after every
 * commit that changed it), never from a render React did not commit. Unmounting ends
 * it: the server is told the label ended. React names no cause for a change, so the
 * server shows what changed and not who asked for it. Without the label it is React's
 * hook and reports nothing; give the label on every render of a component or on none,
 * as the hooks it calls must be the same on every render.
 *
 * Inside a hidden `<Activity>` (React 19.2 and later), which cleans effects up, it reports
 * as if unmounted: the label ends while hidden and is live again when shown, with the
 * value shown then and no action.
 */
export function useState<State>(
  initialState: State | (() => State),
  options?: ReportedHookOptions,
): [State, React.Dispatch<React.SetStateAction<State>>];
export function useState<State = undefined>(): [
  State | undefined,
  React.Dispatch<React.SetStateAction<State | undefined>>,
];
export function useState<State>(
  initialState?: State | (() => State),
  options?: ReportedHookOptions,
): [State | undefined, React.Dispatch<React.SetStateAction<State | undefined>>] {
  const stateAndSetter = React.useState(initialState);
  if (options !== undefined) {
    useCommittedReport('useState', options.identify, stateAndSetter[0]);
  }
  return stateAndSetter;
}
