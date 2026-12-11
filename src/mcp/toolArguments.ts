import type { EventQuery, EventStore } from './eventStore';
import { EVENT_SOURCES, pathSteps, type EventConditions } from './eventFilters';
import { parseCursor } from './eventViews';

/**
 * Reads the arguments of a tool call, and refuses one that is wrong with a message that
 * says what to send instead: the model reads it and calls again.
 */

/** A call the caller can put right: a wrong argument, an id that is not held. Its message goes to the model. */
export class ToolInputError extends Error {}

export type ToolArguments = Record<string, unknown>;

/**
 * Refuses an argument the tool does not take. Ignored, it did something worse than
 * fail: `list_events({ cursor })`, `cursor` being a field of every result, returned the
 * whole session with no word that the cursor was not read.
 */
export function refuseUnknownArguments(
  toolName: string,
  toolArguments: ToolArguments,
  validNames: ReadonlyArray<string>,
): void {
  const unknownNames = Object.keys(toolArguments).filter((name) => !validNames.includes(name));
  if (unknownNames.length === 0) {
    return;
  }
  const valid = validNames.length === 0 ? 'none' : validNames.join(', ');
  const quoted = unknownNames.map((name) => `"${name}"`).join(', ');
  throw new ToolInputError(`${toolName} does not take ${quoted}. Its arguments: ${valid}`);
}

export function readInteger(
  toolArguments: ToolArguments,
  name: string,
  fallback: number,
  lowest: number,
  highest: number,
): number {
  const value = toolArguments[name];
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < lowest || value > highest) {
    throw new ToolInputError(`"${name}" must be a whole number from ${lowest} to ${highest}`);
  }
  return value;
}

export function readText(toolArguments: ToolArguments, name: string): string | undefined {
  const value = toolArguments[name];
  if (value !== undefined && typeof value !== 'string') {
    throw new ToolInputError(`"${name}" must be a string`);
  }
  return value;
}

/** One of `choices`, or `fallback` when the argument is not given. */
export function readChoice<Choice extends string>(
  toolArguments: ToolArguments,
  name: string,
  choices: ReadonlyArray<Choice>,
  fallback: Choice,
): Choice {
  const value = toolArguments[name] ?? fallback;
  if (!choices.includes(value as Choice)) {
    throw new ToolInputError(`"${name}" must be one of: ${choices.join(', ')}`);
  }
  return value as Choice;
}

/** A string, or a list of strings that are alternatives: `"tick"`, `["tick", "tock"]`. */
export function readTextList(toolArguments: ToolArguments, name: string): string[] | undefined {
  const value = toolArguments[name];
  if (value === undefined) {
    return undefined;
  }
  const list = Array.isArray(value) ? value : [value];
  if (list.length === 0 || !list.every((item) => typeof item === 'string' && item !== '')) {
    throw new ToolInputError(`"${name}" must be a string, or a list of strings, none empty`);
  }
  return list as string[];
}

const CONDITION_NAMES = ['source', 'label', 'path', 'action', 'error'];

/** `error: true`, the one value it takes: an event that carries an error. */
function readHasError(toolArguments: ToolArguments, prefix: string): true | undefined {
  const hasError = toolArguments.error;
  if (hasError !== undefined && hasError !== true) {
    throw new ToolInputError(`"${prefix}error" can only be true: the events that carry an error`);
  }
  return hasError;
}

/** The conditions an event is filtered by, read from `source`, `label`, `path`, `action` and `error`. */
function readConditions(toolArguments: ToolArguments, prefix: string): EventConditions {
  const sources = readTextList(toolArguments, 'source');
  const unknownSource = sources?.find((source) => !EVENT_SOURCES.includes(source));
  if (unknownSource !== undefined) {
    throw new ToolInputError(
      `"${prefix}source" "${unknownSource}" is no source. The sources: ${EVENT_SOURCES.join(', ')}`,
    );
  }
  const pathTexts = readTextList(toolArguments, 'path');
  const paths = pathTexts?.map((path) => {
    const steps = pathSteps(path);
    if (steps === undefined) {
      throw new ToolInputError(`"${prefix}path" "${path}" is no path`);
    }
    return steps;
  });
  return {
    sources,
    labels: readTextList(toolArguments, 'label'),
    paths,
    actions: readTextList(toolArguments, 'action'),
    hasError: readHasError(toolArguments, prefix),
  };
}

function readExcept(toolArguments: ToolArguments): EventConditions {
  const except = toolArguments.except;
  if (except === undefined) {
    return {};
  }
  if (typeof except !== 'object' || except === null || Array.isArray(except)) {
    throw new ToolInputError(`"except" must be an object of ${CONDITION_NAMES.join(', ')}`);
  }
  refuseUnknownArguments('"except"', except as ToolArguments, CONDITION_NAMES);
  return readConditions(except as ToolArguments, 'except.');
}

/** The cursor of `since`, or of `cursor`, the same argument under the name results give it. */
function readSince(toolArguments: ToolArguments): string | undefined {
  const since = readText(toolArguments, 'since');
  const cursor = readText(toolArguments, 'cursor');
  if (since !== undefined && cursor !== undefined && since !== cursor) {
    throw new ToolInputError('"cursor" is another name of "since": give one of them');
  }
  return since ?? cursor;
}

/**
 * The query the cursor (`since` or `cursor`), `match` and the filters ask for. Without
 * a cursor, events are wanted from `defaultAfterId` on.
 */
export function readQuery(
  store: EventStore,
  toolArguments: ToolArguments,
  defaultAfterId: number,
  limit: number,
): EventQuery {
  const since = readSince(toolArguments);
  const match = readText(toolArguments, 'match');
  const filter = { wanted: readConditions(toolArguments, ''), except: readExcept(toolArguments) };
  if (since === undefined) {
    return { sessionNumber: store.sessionNumber, afterId: defaultAfterId, match, filter, limit };
  }
  const cursor = parseCursor(since);
  if (cursor === undefined) {
    throw new ToolInputError(`"since" must be a cursor from an earlier result, not "${since}"`);
  }
  return { sessionNumber: cursor.sessionNumber, afterId: cursor.eventId, match, filter, limit };
}
