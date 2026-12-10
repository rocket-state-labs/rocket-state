import type { InstrumentationLabel, ReactionCause } from '../instrumentation';
import type { PodNode } from '../node';
import { labelInPath, pathStep } from '../mcp/wire';
import { Origin } from '../origin';
import { Satellite } from '../satellite';
import { readActiveOrigin, type TrackableSource } from '../tracking';
import { collectionHooks } from '../values';
import type { InstrumentationEvent, InstrumentationSource } from '../types';

const UNLABELLED_POD = '(unlabelled pod)';

/**
 * An `onChange` listener and a `liftoff()` callback each run inside a small
 * satellite that carries no label of its own. Their report is emitted from inside
 * that satellite, so the bridge notes here which listener it belongs to and can
 * name it when the listener goes on to write a pod.
 */
const listenerNames = new WeakMap<object, string>();

/**
 * Turns an event as the engine emits it into what DevTools shows: the hook that
 * created the thing (when a hook did) and the names of the pods that triggered it.
 *
 * This work happens here, in the DevTools entry, and never in the core: an app
 * that does not enable the bridge pays for none of it.
 */
export function resolveInstrumentationEvent(
  source: InstrumentationSource,
  label: InstrumentationLabel,
  cause: ReactionCause | undefined,
  value: unknown,
  action: unknown,
): InstrumentationEvent | undefined {
  if (source === 'broadcast') {
    // `broadcast(name, payload, origin)` hands its arguments over as the label, the action
    // and the cause (`broadcast.ts`). An `origin(...)` in the last place is the origin, as
    // for a write (`takeOrigin`): `broadcast('saved', origin('Editor'))` has no payload.
    // Without one, the broadcast is named after whoever is running, as a write is. A name
    // that is no string, which the types refuse, reports nothing and throws nothing.
    // (Written here and not in a function of its own: 20 bytes of the bridge)
    if (typeof label !== 'string') {
      return undefined;
    }
    const isPayloadTheOrigin = cause === undefined && action instanceof Origin;
    return {
      source,
      identify: label,
      action: isPayloadTheOrigin ? undefined : action,
      origin: describeOrigin((isPayloadTheOrigin ? action : cause) ?? readActiveOrigin()),
    };
  }
  const identify = readLabelText(label);
  // Nothing to report for `liftoff(source, onReady, {})`, an options object with no
  // label in it, nor for what a component made that is not on screen
  if (identify === undefined || (typeof label === 'object' && label.isOffScreen === true)) {
    return undefined;
  }
  const hookName = typeof label === 'object' ? label.source : undefined;
  const activeOrigin = readActiveOrigin();
  if ((source === 'onChange' || source === 'liftoff') && activeOrigin instanceof Satellite) {
    listenerNames.set(activeOrigin, `${source}/${identify}`);
  }
  return {
    source: hookName ?? source,
    identify,
    value,
    action,
    triggeredBy: describeTriggers(source, cause),
    origin: isWrite(hookName ?? source) ? describeOrigin(activeOrigin) : undefined,
  };
}

/** Only a report of a change to state says where the change came from. */
function isWrite(source: InstrumentationSource): boolean {
  switch (source) {
    case 'pod':
    case 'usePod':
    case 'refPod':
    case 'useRefPod':
    case 'reducerPod':
    case 'useReducerPod':
    case 'asyncPod':
    case 'useAsyncPod':
      return true;
    default:
      return false;
  }
}

/**
 * Names whoever is making the write: the `origin(...)` given at the call site, or
 * the labelled satellite or listener that is running. Anything else has no name.
 */
function describeOrigin(activeOrigin: unknown): string | undefined {
  if (activeOrigin instanceof Origin) {
    return activeOrigin.name;
  }
  if (!(activeOrigin instanceof Satellite)) {
    return undefined;
  }
  const label = activeOrigin.identify;
  const labelText = label === undefined ? undefined : readLabelText(label);
  if (labelText === undefined) {
    return listenerNames.get(activeOrigin);
  }
  const hookName = typeof label === 'object' ? label.source : undefined;
  return `${hookName ?? 'satellite'}/${labelText}`;
}

function describeTriggers(
  source: InstrumentationSource,
  cause: ReactionCause | undefined,
): string[] | undefined {
  if (cause !== undefined) {
    return describeCause(cause);
  }
  // A `liftoff()` that fires on its very first run had no earlier run to compare with
  return source === 'liftoff' ? [] : undefined;
}

function readLabelText(label: InstrumentationLabel): string | undefined {
  return typeof label === 'object' ? label.identify : label;
}

/**
 * The label of the root pod each name in a list of triggers starts with: `only` and
 * `except` match a label exactly, and a label may contain dots (`Catalog.preview`),
 * so that cannot be read back from the name.
 */
export const triggerLabels = new WeakMap<ReadonlyArray<string>, string[]>();

/**
 * Names every pod the reaction had read that holds a new value now. A computed pod is
 * named when the app has worked its new value out: reporting never works one out (the
 * reaction may not read it again, and then nothing would have).
 */
function describeCause(cause: ReactionCause): string[] {
  const changedPods: string[] = [];
  const labels: string[] = [];
  triggerLabels.set(changedPods, labels);
  // (An `onChange` listener watches exactly one pod, and is called because it changed)
  const sources = cause instanceof Map ? cause : new Map([[cause as TrackableSource, -1]]);
  for (const [source, versionSeen] of sources as ReadonlyMap<TrackableSource, number>) {
    if (source.version === versionSeen) {
      continue;
    }
    const [description, label] = describePod(source);
    if (!changedPods.includes(description)) {
      changedPods.push(description);
      labels.push(label);
    }
  }
  return changedPods;
}

/**
 * `Cart.items[0].name`: the label of the root pod (`labelInPath`), then the steps to this pod,
 * as code writes them (`pathStep`; `Users.get("u1").name` through a `Map`), which is also
 * how the MCP server writes the path of a change (`src/mcp/changes.ts`). Given with the
 * label, or `(unlabelled pod)` twice.
 */
function describePod(source: TrackableSource): [string, string] {
  let path = '';
  let node = source as PodNode<unknown>;
  while (node.parent !== undefined) {
    // (Once `enableMapsAndSets()` was called, a step that also writes `.get("u1")`,
    // `.size` and `.has("u1")` below a `Map` or a `Set`, and stops the path at one whose
    // key no text names: `collections/collectionPaths.ts`)
    path = (collectionHooks.entryPathStep ?? pathStep)(
      node.keyInParent,
      node.parent.currentValue,
      path,
    );
    node = node.parent;
  }
  const label = node.podOptions?.identify ?? node.podOptions?.ownerLabel;
  const labelText = label === undefined ? undefined : readLabelText(label);
  return labelText === undefined
    ? [UNLABELLED_POD, UNLABELLED_POD]
    : [labelInPath(labelText) + path, labelText];
}
