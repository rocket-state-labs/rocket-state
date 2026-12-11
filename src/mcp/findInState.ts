import { boundValue } from './bounded';
import { isTag } from './changes';
import type { EventStore } from './eventStore';
import { latestCursor } from './eventViews';
import { readStatePath } from './labelledPaths';
import {
  readChoice,
  readInteger,
  readText,
  ToolInputError,
  type ToolArguments,
} from './toolArguments';
import { entryStep, labelInPath, pathStep } from './wire';

/**
 * `find_in_state`: where a key or a value is, in every label at once. An agent that
 * looks for "ada@example.com" or a `userId` in nine stores asks once, instead of
 * reading them all page by page.
 */

const LONGEST_PATTERN = 200;
/** A string is searched in its first this many characters: a pattern is run on nothing longer. */
const LONGEST_TEXT_SEARCHED = 10000;
/** How much of a string value a match shows around what matched. */
const EXCERPT_LENGTH = 120;
/** The search stops after this many values, and says so: a state can be very large. */
const MOST_VALUES_VISITED = 200000;

type Where = 'keys' | 'values' | 'both';

interface Search {
  test: (text: string) => boolean;
  where: Where;
  mostResults: number;
  matches: Array<Record<string, unknown>>;
  moreCount: number;
  visitedCount: number;
}

function createTest(toolArguments: ToolArguments): (text: string) => boolean {
  const text = readText(toolArguments, 'text');
  const pattern = readText(toolArguments, 'pattern');
  if ((text === undefined) === (pattern === undefined) || text === '' || pattern === '') {
    throw new ToolInputError(
      'Give "text" (a part of a key or value) or "pattern" (a regular expression), one of them',
    );
  }
  if (text !== undefined) {
    const wanted = text.toLowerCase();
    return (candidate) => candidate.toLowerCase().includes(wanted);
  }
  if ((pattern as string).length > LONGEST_PATTERN) {
    throw new ToolInputError(`"pattern" may be at most ${LONGEST_PATTERN} characters long`);
  }
  let expression: RegExp;
  try {
    expression = new RegExp(pattern as string, 'i');
  } catch (error) {
    throw new ToolInputError(`"pattern" is no regular expression: ${(error as Error).message}`);
  }
  return (candidate) => expression.test(candidate.slice(0, LONGEST_TEXT_SEARCHED));
}

/** A value as a match shows it: a container summed up, a long string cut. */
function excerpt(value: unknown): unknown {
  if (typeof value === 'string' && value.length > EXCERPT_LENGTH) {
    return `${value.slice(0, EXCERPT_LENGTH)}… (+${value.length - EXCERPT_LENGTH} characters)`;
  }
  return boundValue(value, 0);
}

function addMatch(search: Search, path: string, value: unknown, on: 'key' | 'value'): void {
  if (search.matches.length === search.mostResults) {
    search.moreCount += 1;
    return;
  }
  search.matches.push({ path, on, value: excerpt(value) });
}

function testKey(search: Search, key: string, path: string, value: unknown): void {
  if (search.where !== 'values' && search.test(key)) {
    addMatch(search, path, value, 'key');
  }
}

/** Visits `value` at `path` and everything inside it, noting what matches. */
function visit(search: Search, path: string, value: unknown): void {
  search.visitedCount += 1;
  if (search.visitedCount > MOST_VALUES_VISITED) {
    return;
  }
  if (isTag(value)) {
    visitTag(search, path, value);
    return;
  }
  if (typeof value === 'object' && value !== null) {
    for (const [key, inner] of Object.entries(value)) {
      const innerPath = path + pathStep(key, value, '');
      if (!Array.isArray(value)) {
        testKey(search, key, innerPath, inner);
      }
      visit(search, innerPath, inner);
    }
    return;
  }
  if (search.where !== 'keys' && search.test(String(value))) {
    addMatch(search, path, value, 'value');
  }
}

/** A `Map` by its entries, a `Set` by its members, and another tag by what it holds (a `Date`'s text). */
function visitTag(search: Search, path: string, tag: { __type: unknown; value?: unknown }): void {
  const members = Array.isArray(tag.value) ? (tag.value as unknown[]) : undefined;
  if (members === undefined || (tag.__type !== 'Map' && tag.__type !== 'Set')) {
    if (tag.value !== undefined && typeof tag.value !== 'object') {
      visit(search, path, tag.value);
    }
    return;
  }
  for (const member of members) {
    const isEntry = tag.__type === 'Map';
    const key = isEntry ? (member as unknown[])[0] : member;
    const step = entryStep(isEntry ? 'get' : 'has', key);
    if (step === undefined) {
      continue;
    }
    if (isEntry) {
      testKey(search, String(key), path + step, (member as unknown[])[1]);
      visit(search, path + step, (member as unknown[])[1]);
    } else {
      visit(search, path + step, key);
    }
  }
}

export function findInState(
  store: EventStore,
  toolArguments: ToolArguments,
): Record<string, unknown> {
  const search: Search = {
    test: createTest(toolArguments),
    where: readChoice<Where>(toolArguments, 'in', ['keys', 'values', 'both'], 'both'),
    mostResults: readInteger(toolArguments, 'maxResults', 20, 1, 100),
    matches: [],
    moreCount: 0,
    visitedCount: 0,
  };
  const path = readText(toolArguments, 'path');
  if (path === undefined || path === '') {
    for (const [label, value] of store.state) {
      testKey(search, label, labelInPath(label), value);
      visit(search, labelInPath(label), value);
    }
  } else {
    const read = readStatePath(store, path);
    if (read.problem !== undefined) {
      throw new ToolInputError(read.problem);
    }
    visit(search, path, read.value);
  }
  const result: Record<string, unknown> = { cursor: latestCursor(store), matches: search.matches };
  if (search.moreCount > 0) {
    result.moreMatches = `${search.moreCount} more: raise "maxResults", or give "path" to search one part`;
  }
  if (search.visitedCount > MOST_VALUES_VISITED) {
    result.searchStopped = `Stopped after ${MOST_VALUES_VISITED} values: give "path" to search one part`;
  }
  return result;
}
