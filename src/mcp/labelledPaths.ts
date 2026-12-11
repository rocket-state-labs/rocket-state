import { boundNames } from './eventViews';
import type { EventStore } from './eventStore';
import { readPath, readQuotedName, type PathRead } from './paths';

/**
 * Reads a path of the tools (`Cart.items[0]`, `["Catalog.preview"].summary`) in the
 * state the server holds, and says why one names nothing: no such label, a label whose
 * report ended, or no such part of it.
 */

/**
 * What a path names: a value, or why there is none (`problem`, a sentence for the
 * model), which is an answer when the path's label ended and a mistake otherwise.
 */
export type LabelledRead =
  { value: unknown; problem?: undefined } | { problem: string; hasEnded: boolean };

/** The label a path begins with, and how many characters of the path it takes. */
function findLabel(
  labels: ReadonlySet<string>,
  path: string,
): { name: string; length: number } | undefined {
  const quoted = /^\[("(?:[^"\\]|\\.)*")\]/.exec(path);
  if (quoted !== null) {
    const name = readQuotedName(quoted[1]);
    return name !== undefined && labels.has(name) ? { name, length: quoted[0].length } : undefined;
  }
  const bareName = (/^[^.[]*/.exec(path) as RegExpExecArray)[0];
  if (labels.has(bareName)) {
    return { name: bareName, length: bareName.length };
  }
  const longestLabel = Array.from(labels)
    .filter(
      (candidate) =>
        path === candidate || path.startsWith(`${candidate}.`) || path.startsWith(`${candidate}[`),
    )
    .sort((first, second) => second.length - first.length)[0];
  return longestLabel === undefined
    ? undefined
    : { name: longestLabel, length: longestLabel.length };
}

/**
 * The value at a path as the tools write one (`labelInPath`): a quoted first step is a
 * label exactly (`["Catalog.preview"].summary`), and a bare one is the label up to the
 * first `.` or `[` (`Catalog.preview` is the field `preview` of `Catalog`).
 *
 * Only when no label is that bare first step at all is the path taken to begin with the
 * longest label that fits it, dots and brackets included: a path written before labels
 * were quoted, or typed by a person (`app.config.theme`). That can never hide a label
 * that is the bare first step.
 */
function readLabelledPath(store: EventStore, path: string): PathRead {
  const label = findLabel(new Set(store.state.keys()), path);
  if (label === undefined) {
    return { wasFound: false, value: undefined };
  }
  return readPath(store.state.get(label.name), path.slice(label.length));
}

/** The labels a path names nothing under, listed for the model to choose from. */
function describeLabels(store: EventStore): string {
  const { shown, moreCount } = boundNames(Array.from(store.state.keys()));
  const more = moreCount > 0 ? ` and ${moreCount} more` : '';
  return `${shown.join(', ') || 'none yet'}${more}`;
}

/** The value at `path`, or a sentence that says why there is none. */
export function readStatePath(store: EventStore, path: string): LabelledRead {
  const { wasFound, value } = readLabelledPath(store, path);
  if (wasFound) {
    return { value };
  }
  const endedLabels = Array.from(store.labels)
    .filter(([, record]) => record.endedAtEventId !== undefined)
    .map(([label]) => label);
  const endedLabel = findLabel(new Set(endedLabels), path);
  if (endedLabel !== undefined && findLabel(new Set(store.state.keys()), path) === undefined) {
    const endedAt = store.labels.get(endedLabel.name)?.endedAtEventId;
    return {
      hasEnded: true,
      problem: `"${endedLabel.name}" ended at event ${endedAt}: its report was stopped (a store disconnected, a component unmounted), so it holds no state now. A new report under that label brings it back.`,
    };
  }
  return { hasEnded: false, problem: `Nothing at "${path}". Labels: ${describeLabels(store)}` };
}
