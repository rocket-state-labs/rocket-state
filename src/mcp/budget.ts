import type { ToolArguments } from './toolArguments';
import { readInteger } from './toolArguments';

/**
 * How large a result may be. Cutting every level of a value (`boundValue`) is not
 * enough: twenty items of forty keys, four levels deep, are a million values, and nine
 * stores side by side are nine times that. So a result that reads values has a size it
 * must fit in, as the text the client is sent, and is made shallower until it does.
 *
 * Claude Code saves a text result to a file instead of showing it once it is longer than
 * 25,000 tokens or than 50,000 characters, unless the tool declares in its `tools/list`
 * entry how long its results may be, which then stands for both
 * (`anthropic/maxResultSizeChars`). JSON runs at about three characters a token: the
 * default, 24,000 characters, is a third of the tokens. The most a caller may ask for,
 * 60,000, is above the characters, so the tools that take `maxChars` declare it
 * (`LARGEST_RESULT` in `toolDefinitions.ts`).
 */
export const DEFAULT_MOST_CHARACTERS = 24000;
export const LARGEST_MOST_CHARACTERS = 60000;
const SMALLEST_MOST_CHARACTERS = 2000;

/** The size of a result as the client receives it (`createToolReply` in `protocol.ts`). */
export function resultSize(result: unknown): number {
  return JSON.stringify(result, null, 1).length;
}

/** `maxChars`: the size a result must fit in. */
export function readMostCharacters(toolArguments: ToolArguments): number {
  return readInteger(
    toolArguments,
    'maxChars',
    DEFAULT_MOST_CHARACTERS,
    SMALLEST_MOST_CHARACTERS,
    LARGEST_MOST_CHARACTERS,
  );
}

/** A result made at a depth, the depth it was made at, and whether it fits. */
export interface FittedResult<Result> {
  result: Result;
  depth: number;
  fits: boolean;
}

/**
 * The result `render` makes at the deepest level from `depth` down to `lowestDepth` that
 * fits `mostCharacters`, or the one made at `lowestDepth` when none does.
 */
export function fitDepth<Result>(
  render: (depth: number) => Result,
  depth: number,
  mostCharacters: number,
  lowestDepth: number = 0,
): FittedResult<Result> {
  for (let tried = depth; tried > lowestDepth; tried -= 1) {
    const result = render(tried);
    if (resultSize(result) <= mostCharacters) {
      return { result, depth: tried, fits: true };
    }
  }
  const lowest = Math.min(depth, lowestDepth);
  const result = render(lowest);
  return { result, depth: lowest, fits: resultSize(result) <= mostCharacters };
}

/**
 * What a result says when it was made shallower than asked to fit: `howToSeeMore` is
 * how to ask for less at a time (`ask for a deeper part with "path"`).
 */
export function describeShallower(
  depthAsked: number,
  depthUsed: number,
  howToSeeMore: string,
): string {
  return `Shown ${depthUsed} levels deep instead of ${depthAsked} to fit "maxChars": ${howToSeeMore}, or raise "maxChars" (up to ${LARGEST_MOST_CHARACTERS})`;
}
