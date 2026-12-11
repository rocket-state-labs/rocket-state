/**
 * The last, optional argument of every hook of `rocket-state/adapters/react`. Without it
 * the hook is React's own and reports nothing.
 */
export interface ReportedHookOptions {
  /**
   * The name the MCP server shows the value under, as a pod's `identify` is. Give each
   * mounted component a label of its own (`Row ${id}`): two components mounted under one
   * label are reported apart, the first to mount under the label and the next as `Row#2`
   * (then `#3`, the lowest number free), and the bare label is free again once the first
   * unmounts.
   */
  identify: string;
}

/**
 * What `dispatch` takes: one action, or none for a reducer that takes no action. React
 * 19's own types call it `AnyActionArg`, and those of React 16.8 to 18 have no such name,
 * so it is declared here and the hooks' types read the same with every version.
 */
export type ReducerActionArguments = [] | [action: unknown];
