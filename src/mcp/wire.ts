/**
 * What travels from an app to the MCP server (`npx rocket-state mcp`), and the two
 * defaults both ends must agree on. The DevTools bridge writes these messages
 * (`src/devtools/mcpSender.ts`), the server reads them (`src/mcp/eventStore.ts`).
 *
 * The property names below cross a process boundary as JSON, so none of them may be
 * on the build's list of shortened names: `pnpm test:dist` checks this file.
 */
import type { InstrumentationSource } from '../types';

/** Where the server listens and the app sends when neither is told otherwise. */
export const DEFAULT_MCP_PORT = 7717;
/**
 * An address, not the name `localhost`: on a machine where that name means `::1`
 * first, reports sent to it would never reach a server that listens on this address.
 */
export const DEFAULT_MCP_HOST = '127.0.0.1';

/**
 * How the server answers a batch it took from a session whose state it does not have:
 * the app then sends the whole state, at once.
 */
export const STATE_WANTED_STATUS = 409;

/** How many events the server keeps when the app does not say (`lru`). */
export const DEFAULT_EVENT_LIMIT = 100;

/**
 * `true` for a report that carries a pod's value: pods are the state, while satellites,
 * listeners and reading hooks only appear as events.
 */
export function carriesState(source: InstrumentationSource): boolean {
  switch (source) {
    case 'pod':
    case 'computedPod':
    case 'usePod':
    case 'refPod':
    case 'useRefPod':
    case 'useSyncedPod':
    case 'reducerPod':
    case 'asyncPod':
    case 'useReducerPod':
    case 'useAsyncPod':
      return true;
    default:
      return false;
  }
}

/**
 * `true` for the report of an adapter (`src/adapters/`): what a store of another library
 * holds, or a React hook. Every one of them carries state. Asked by the server alone,
 * and kept apart from `carriesState` so that the DevTools bridge, which asks that one
 * for every report of a pod, does not carry these names.
 */
export function isAdapterSource(source: InstrumentationSource): boolean {
  return ADAPTER_SOURCES.includes(source);
}

/** Every source an adapter reports under. The server's `source` filter must know each. */
export const ADAPTER_SOURCES: ReadonlyArray<InstrumentationSource> = [
  'redux',
  'zustand',
  'mobx',
  'valtio',
  'jotai',
  'recoil',
  'legend',
  'xstate',
  'xstateStore',
  'useState',
  'useReducer',
  'useMemo',
  'useActionState',
  'useOptimistic',
  'useReport',
  'tanstackQuery',
  'store',
];

/** One `enable({ mcp })` call: a new session makes the server forget the one before. */
export interface WireSession {
  /** Made up by the app when `enable()` is called; another id is another session. */
  id: string;
  /** The `name` given to `enable()`, or `"Rocket State"`. */
  name: string;
  /** When `enable()` was called, in milliseconds since 1970. */
  startedAt: number;
  lru?: number;
  only?: ReadonlyArray<string>;
  except?: ReadonlyArray<string>;
}

/** One report of the bridge, as it is sent. Values are made safe for JSON first (`toWireJson`). */
export interface WireEvent {
  /** When it was reported, in milliseconds since 1970. */
  at: number;
  source: InstrumentationSource;
  identify: string;
  origin?: string;
  triggeredBy?: ReadonlyArray<string>;
  action?: unknown;
  /** The pod's new value, or what a reaction produced. Absent when there is none. */
  value?: unknown;
  /**
   * The last event of a label whose report was stopped (a store disconnected, a component
   * unmounted): it carries no value, and the server stops showing the label's state.
   */
  ended?: true;
  /**
   * Something threw, as `"<name>: <message>"`. On an event of a label, which carries no
   * value, that store's action failed; on one of the source `error`, `identify` is the
   * kind (`uncaught`, `unhandled rejection`, `mobx reaction`). It never changes state.
   */
  error?: string;
  /**
   * The store's state after the action is the very object it was before (or holds the
   * same top-level values): content that changed all the same was changed in place.
   */
  sameObject?: true;
}

/** The body of one `POST /events`. */
export interface WireBatch {
  session: WireSession;
  /** The number of the first event below, counting every event the app reported in this session from 1. */
  first: number;
  events: ReadonlyArray<WireEvent>;
  /**
   * The latest value of every labelled pod. Sent with the first batch of a session and
   * with the batch after one that could not be delivered, so a server started late,
   * or one that missed events, still knows the whole state.
   */
  state?: Readonly<Record<string, unknown>>;
  /**
   * Sent with `state`: what each pod an event below reports held before the first of
   * them, when it had been reported before. The server finds what an event changed by
   * comparing its value with the one before it, and after reports that were lost the
   * value it last had is older than that: the difference belongs to no event it holds.
   */
  stateBefore?: Readonly<Record<string, unknown>>;
}

/**
 * One step of a path, as code writes it, followed by `pathAfter`: `[0]` for a position
 * in a list (`parentValue` is the value the step is taken in), `.name` for a name that
 * may follow a dot, and `["eu.west"]` (JSON's quoting) for any other name. The DevTools
 * bridge names a pod with it (`Cart.items[0].name`, written from the end) and the server
 * the path of a change, so the two are one spelling, and `get_state` reads every path
 * back to the value it names: `Rollout.eu.west` would be two steps. (The step into an
 * entry of a `Map`, `.get("u1")`, is written by `collections/collectionPaths.ts`, which
 * the bridge asks in place of this function once `enableMapsAndSets()` was called, and
 * by `changes.ts` on the server)
 */
export function pathStep(key: unknown, parentValue: unknown, pathAfter: string): string {
  const name = String(key);
  if (Array.isArray(parentValue) && /^\d+$/.test(name)) {
    return `[${name}]${pathAfter}`;
  }
  // (A name code can write after a dot)
  return (/^[a-z_$][\w$]*$/i.test(name) ? `.${name}` : `[${JSON.stringify(name)}]`) + pathAfter;
}

/**
 * The step into an entry of a `Map` (`member` `get`) or to whether a `Map` or a `Set`
 * has a key (`has`), as code writes the read: `.get("u1")`, `.get(42)`, `.has(true)`,
 * with the key in JSON's spelling. `undefined` for a key that no text names and reads
 * back as the same key: an object, a symbol, a `bigint`, `NaN`, and `undefined` and
 * `null`, which the wire cannot tell apart (a `Map` goes on the wire as a list of pairs,
 * and JSON writes `undefined` in a list as `null`). The bridge writes it for a pod
 * (`collections/collectionPaths.ts`) and the server for a change (`changes.ts`).
 */
export function entryStep(member: 'get' | 'has', key: unknown): string | undefined {
  const isNamed =
    typeof key === 'string' ||
    typeof key === 'boolean' ||
    (typeof key === 'number' && Number.isFinite(key));
  return isNamed ? `.${member}(${JSON.stringify(key)})` : undefined;
}

/**
 * The first step of a path: the label of the root pod, as the developer wrote it
 * (`Cart`, `Cart total`), and quoted only when it holds a `.` or a `[`, the two
 * characters a step begins with, or is empty (`["Catalog.preview"]`). So
 * `Catalog.preview` is always the field `preview` of the pod `Catalog`, whatever other
 * labels there are, and a path reads back to the value it names.
 */
export function labelInPath(label: string): string {
  return /^$|[.[]/.test(label) ? JSON.stringify([label]) : label;
}

/**
 * A host as an address writes it. An IPv6 address goes in brackets there (`[::1]`),
 * and one that already has them is left as it is; a name or an IPv4 address is
 * written as it stands.
 */
export function hostInUrl(host: string): string {
  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
}
