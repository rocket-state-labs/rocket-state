/** How `reportMobxObservable()` reports a store. */
export interface ReportMobxObservableOptions {
  /** The name the MCP server shows the observable under, as a pod's `identify` is. */
  identify: string;
  /**
   * Reports computed values too, each beside the data it derives from, so that the server
   * shows `Cart.total`: `true` for every computed value of the store, or a list of names
   * (`['total', 'visibleTodos']`). For an observable object or a class instance made
   * observable; ignored for anything else, and the computed values of the objects a store
   * holds are not reported. Left out by default, because reading one costs the app: while
   * a session is on, MobX treats it as observed, keeps its value and computes it again
   * after every change of what it reads, even where nothing of the app reads it, and
   * calls its `onBecomeObserved` handlers. Each is read on its own: one that throws is
   * shown as the error it threw (`{ __type: 'Error', value: 'Error: Out of stock' }`), and
   * the rest is reported as usual. What one returns is copied as plain data, the
   * observables in a plain array or object it returns included, and the functions in a
   * plain object it returns left out. `true` finds the computed values named by a string,
   * own or inherited, whichever way they were declared (`makeObservable`,
   * `makeAutoObservable`, `observable()`, decorators); a listed name that is not a
   * computed value of the store is not read.
   */
  computeds?: true | readonly string[] | undefined;
  /**
   * Members of the store to leave out, by their exact names: `['api', 'rootStore']`. An
   * omitted member is not read, so a change of it is not reported and nothing of it
   * reaches the session. Only the store's own members are named so (not a field of an
   * object it holds), and the same object reached through another member is not left
   * out; nor is anything that `toJS` reaches inside a member through a reference back to
   * the store, if the store is observable. For an observable object or class instance, and
   * for an object that is not observable (below); ignored for an observable array, `Map`,
   * `Set` or box. With it, the store is copied member by member (below), and its methods
   * and other function members are left out.
   */
  omit?: readonly string[] | undefined;
}
