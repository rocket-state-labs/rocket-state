import { reportState } from '../reportedState';
import { isHydrationPending, originOfReset } from './changeOrigin';

export interface ZustandReporterOptions {
  /** The name the MCP server shows the store under, as a pod's `identify` is. */
  identify: string;
}

/**
 * A Zustand middleware that reports the store it creates, and every change with what
 * caused it, to the MCP session that is on. Made by `zustandReporter()`.
 *
 * It hands the store on with the type it was given, in any position: Zustand's own
 * middlewares outside and inside it keep theirs, with no cast. (Typed by the store's
 * function alone, without Zustand's types: the first signature takes its type from
 * where the reporter is used, so that Zustand 4's middlewares, which read the state's
 * type from the function they are given, are not handed `never[]` for an empty list)
 */
export interface ZustandReporter {
  <Creator>(
    initializer: unknown extends Creator ? never : [Creator][Creator extends unknown ? 0 : never],
  ): Creator;
  <Creator>(initializer: Creator): Creator;
  /**
   * Ends the report of the store the reporter reports (the last it made: an earlier one
   * is reported no more already). While a session is on, the server is told the label
   * ended. The store goes on working as before: the `set` its functions were handed
   * passes writes on as it did, unread, and `store.setState` is put back. Call it when a
   * store is thrown away while the program goes on: a store made per request on a
   * server, or the store of one test.
   */
  stopReporting(): void;
}

/** A `set` of Zustand: what a middleware hands on, and `store.setState`. */
type ZustandSetState = (...writeArguments: unknown[]) => unknown;

/** The store API Zustand hands a middleware, the part the reporter uses. */
interface ZustandStoreApi {
  getState(): unknown;
  setState: ZustandSetState;
  subscribe(listener: () => void): () => void;
}

type ZustandStateCreator = (
  set: ZustandSetState,
  get: unknown,
  api: ZustandStoreApi | undefined,
) => unknown;

/**
 * A write under way through the reporter: the action it was named with, and whether its
 * change was reported.
 */
interface WriteUnderWay {
  action: unknown;
  isReported: boolean;
}

/** A name, as Zustand's `devtools` takes it, is the action `{ type: name }`. */
function describeAction(nameOrAction: unknown): unknown {
  return typeof nameOrAction === 'string' ? { type: nameOrAction } : nameOrAction;
}

/**
 * Reports a Zustand store to the MCP session that is on: its state as the store is
 * created, and every change with its action, where the app named one. Put it around
 * the function that makes the state, inside every other middleware:
 *
 * ```ts
 * const useCart = create<Cart>()(
 *   devtools(persist(zustandReporter({ identify: 'Cart' })((set) => ({
 *     items: [],
 *     add: (item) => set((cart) => ({ items: [...cart.items, item] }), false, 'cart/add'),
 *   })), { name: 'cart' })),
 * );
 * useCart.setState({ items: [] }, false, 'cart/emptied');
 * ```
 *
 * The action of a change is the third argument of the `set` that made it, as `devtools`
 * takes it: a name is `{ type: name }`, an object is as it was given (the `redux`
 * middleware passes each action it dispatches). Both the `set` handed to the store's
 * function and `store.setState` are read. A write given none has no action: nothing is
 * guessed. The reporter reads the third argument on every release; Zustand's `devtools`
 * takes it from 3.1.0 on (and its types from 3.1.0 on), `redux` passes it from 3.6.6.
 * Before 3.6.6, `devtools` puts a `setState` of its own on the store after the reporter,
 * which passes a `store.setState()` on without its name: that change has no action.
 *
 * A change no `set` of the reporter made came from a middleware outside it: one made
 * while the `persist` middleware has not hydrated the store (`hasHydrated()` is false,
 * from Zustand 3.6.3) has the origin `persist`. That is the hydration, with synchronous
 * storage too (inside `persist`, the reporter listens before the store is hydrated), and
 * after `rehydrate()`; the app's own writes while asynchronous storage answers keep their
 * actions and have no origin. Others (`devtools` going back in time, a hydration that
 * failed and was not tried again) have none. A change back to the very object the store
 * was created with, `store.setState(store.getInitialState(), true)`, has the origin
 * `reset` (Zustand 4.5.0 and later).
 *
 * In another position it still reports every change, with less: outside `devtools`, no
 * change has an action (`devtools` passes a write on without it); outside `persist`, a
 * hydration has no origin. Put `combine(...)` inside it, whole: inside `combine`, it would
 * report the state without `combine`'s part until the first change. `immer` and
 * `subscribeWithSelector` may go on either side.
 *
 * One reporter is for one store: to report several, give each a reporter of its own,
 * with a label of its own. Given to a second store, it reports that one under the label
 * and the earlier one no more, and lets go of it as `stopReporting()` would; in
 * development a warning says so, once per label. That is what a store made again needs
 * (a module run again by hot reload, a store made per request): the store made last is
 * the one shown. Under React 19's StrictMode, a store made in a `useState` or `useMemo`
 * initializer is made twice and React keeps the first, which is then not shown: make it
 * in a `useRef` instead (React 18 keeps the second).
 *
 * It does nothing until a session is on, never changes a write, and never throws into
 * the store. What it costs: one listener of the store, and one more call and one small
 * object in every write. It works with Zustand 0.2.1 and later (before, a middleware is
 * handed no store, and it reports nothing). Use `reportZustandStore()` for a store the
 * app cannot change where it is created: it sees no action, and tells a hydration from
 * the app's writes less well.
 */
export function zustandReporter(options: ZustandReporterOptions): ZustandReporter {
  /** Ends the report of the store the reporter reports: the last one it made. */
  let endReportsOfStore: (() => void) | undefined;

  function reportCreatedStore(
    initializer: ZustandStateCreator,
    set: ZustandSetState,
    get: unknown,
    api: ZustandStoreApi,
  ): unknown {
    let isReporting = true;
    let writeUnderWay: WriteUnderWay | undefined;

    function noteWrites(write: ZustandSetState): ZustandSetState {
      return (...writeArguments) => {
        if (!isReporting) {
          return write(...writeArguments);
        }
        const enclosingWrite = writeUnderWay;
        writeUnderWay = { action: writeArguments[2], isReported: false };
        // (`finally`: a write whose listener throws must not leave its action noted
        // for the next change)
        try {
          return write(...writeArguments);
        } finally {
          writeUnderWay = enclosingWrite;
        }
      };
    }

    const stateCreated = initializer(noteWrites(set), get, api);
    // The middlewares outside this one have put their `setState` on the store already
    const setStateBefore = api.setState;
    const notingSetState = noteWrites(setStateBefore);
    api.setState = notingSetState;

    // The store holds no state until every middleware has returned
    let isConnecting = true;
    const stateReport = reportState('zustand', options.identify, () =>
      isConnecting ? stateCreated : api.getState(),
    );
    isConnecting = false;

    // (Zustand calls its listeners for a new state only: the reporter, told first, has
    // reported every state before)
    const unsubscribe = api.subscribe(() => {
      const stateNow = api.getState();
      // Listening since the store was created, the reporter is told first: a change
      // made by a write under way, not reported yet, is that write's. (One made while
      // it is reported already came from elsewhere)
      const write = writeUnderWay;
      const isOwnWrite = write !== undefined && !write.isReported;
      if (isOwnWrite) {
        write.isReported = true;
        stateReport.reportChange(describeAction(write.action), originOfReset(api, stateNow));
        return;
      }
      stateReport.reportChange(
        undefined,
        isHydrationPending(api) ? 'persist' : originOfReset(api, stateNow),
      );
    });

    function endReports(): void {
      isReporting = false;
      unsubscribe();
      stateReport.stopReporting();
      if (api.setState === notingSetState) {
        api.setState = setStateBefore;
      }
    }
    // This store took the label over: the earlier one is let go of, its `setState` put
    // back (its label is not its own now, and ending it tells the server nothing)
    endReportsOfStore?.();
    endReportsOfStore = endReports;
    return stateCreated;
  }

  function middleware(initializer: ZustandStateCreator): ZustandStateCreator {
    return (set, get, api) =>
      api === undefined
        ? initializer(set, get, api)
        : reportCreatedStore(initializer, set, get, api);
  }

  function stopReporting(): void {
    endReportsOfStore?.();
    endReportsOfStore = undefined;
  }

  return Object.assign(middleware, { stopReporting }) as ZustandReporter;
}
