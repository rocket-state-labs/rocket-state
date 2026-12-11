import { boundValue, DEFAULT_DEPTH } from './bounded';
import { describeShallower, fitDepth, readMostCharacters, resultSize } from './budget';
import type { EventStore } from './eventStore';
import { latestCursor } from './eventViews';
import { readStatePath } from './labelledPaths';
import { outlineState } from './stateOutline';
import {
  readInteger,
  readText,
  readTextList,
  ToolInputError,
  type ToolArguments,
} from './toolArguments';

type ToolResult = Record<string, unknown>;

/** `get_state` reads at most this many paths in one call. */
const MOST_PATHS = 20;

/** Below this, a whole state shown is less use than its outline, which names each label's source. */
const SHALLOWEST_WHOLE_STATE = 2;

/** Adds what the result should say when it was made shallower than asked to fit. */
function withDepthNote(
  result: ToolResult,
  depthAsked: number,
  depthUsed: number,
  howToSeeMore: string,
): ToolResult {
  if (depthUsed < depthAsked) {
    result.depthUsed = depthUsed;
    result.shallower = describeShallower(depthAsked, depthUsed, howToSeeMore);
  }
  return result;
}

/** The whole state, or, when even two levels of it are too large, its outline. */
function readWholeState(store: EventStore, depth: number, mostCharacters: number): ToolResult {
  const cursor = latestCursor(store);
  const wholeState = Object.fromEntries(store.state);
  const fitted = fitDepth(
    (tried) => ({ cursor, state: boundValue(wholeState, tried) }),
    depth,
    mostCharacters,
    SHALLOWEST_WHOLE_STATE,
  );
  if (fitted.fits) {
    return withDepthNote(fitted.result, depth, fitted.depth, 'ask for one part with "path"');
  }
  const size = resultSize(fitted.result);
  return {
    cursor,
    ...outlineState(store, mostCharacters),
    tooLarge: `The whole state is ${size} characters even ${fitted.depth} levels deep, over "maxChars" (${mostCharacters}): this is its outline. Give "path" (a label, or a label and keys) or "paths" to read parts of it, or find_in_state to find where a value is.`,
  };
}

function readOnePath(
  store: EventStore,
  path: string,
  depth: number,
  mostCharacters: number,
): ToolResult {
  const cursor = latestCursor(store);
  const read = readStatePath(store, path);
  if (read.problem !== undefined && !read.hasEnded) {
    throw new ToolInputError(read.problem);
  }
  if (read.problem !== undefined) {
    // (A label that ended is an answer, not a mistake of the caller's)
    return { cursor, path, ended: read.problem };
  }
  const fitted = fitDepth(
    (tried) => ({ cursor, path, state: boundValue(read.value, tried) }),
    depth,
    mostCharacters,
  );
  return withDepthNote(fitted.result, depth, fitted.depth, 'ask for a deeper part with "path"');
}

/** Several paths at once, each value at one depth, made shallower together until all fit. */
function readSeveralPaths(
  store: EventStore,
  paths: string[],
  depth: number,
  mostCharacters: number,
): ToolResult {
  if (paths.length > MOST_PATHS) {
    throw new ToolInputError(`"paths" may name at most ${MOST_PATHS} paths`);
  }
  const values = new Map<string, unknown>();
  const notFound: Record<string, string> = {};
  for (const path of paths) {
    const read = readStatePath(store, path);
    if (read.problem === undefined) {
      values.set(path, read.value);
    } else {
      notFound[path] = read.problem;
    }
  }
  const cursor = latestCursor(store);
  const fitted = fitDepth(
    (tried) => {
      const shown = Array.from(values, ([path, value]) => [path, boundValue(value, tried)]);
      const result: ToolResult = { cursor, values: Object.fromEntries(shown) };
      if (Object.keys(notFound).length > 0) {
        result.notFound = notFound;
      }
      return result;
    },
    depth,
    mostCharacters,
  );
  return withDepthNote(fitted.result, depth, fitted.depth, 'ask for fewer or deeper paths');
}

export function getState(store: EventStore, toolArguments: ToolArguments): ToolResult {
  const depth = readInteger(toolArguments, 'depth', DEFAULT_DEPTH, 0, 12);
  const mostCharacters = readMostCharacters(toolArguments);
  const path = readText(toolArguments, 'path');
  const paths = readTextList(toolArguments, 'paths');
  if (paths !== undefined) {
    const allPaths = path === undefined || path === '' ? paths : [path, ...paths];
    return readSeveralPaths(store, allPaths, depth, mostCharacters);
  }
  if (path === undefined || path === '') {
    return readWholeState(store, depth, mostCharacters);
  }
  return readOnePath(store, path, depth, mostCharacters);
}
