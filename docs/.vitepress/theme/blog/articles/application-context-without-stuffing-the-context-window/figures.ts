import { DEFAULT_DEPTH } from '../../../../../../src/mcp/bounded';
import { DEFAULT_MOST_CHARACTERS, LARGEST_MOST_CHARACTERS } from '../../../../../../src/mcp/budget';
import { inWords } from '../capture.ts';
import {
  CALLS,
  CAPTURE,
  CLICK_INDEX,
  CLOCK_TICKS,
  EXCEPT_BUFFER,
  NOISY_BUFFER,
  PAGE_EVENTS,
  SIZES,
  WHOLE_STATE,
  maxCharsRange,
  mostPaths,
  shownItems,
  shownKeys,
  shownText,
} from './story.ts';

/** The figures the article's sentences read (`<Fact name="context.waitAll" />`). */
export const FACTS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(SIZES).map(([name, size]) => [name, inWords(size)])),
  detailCost: inWords(SIZES.waitLabel - SIZES.waitPathOnly),
  wholeState: inWords(WHOLE_STATE),
  pageSize: String(PAGE_EVENTS.length),
  clockTicks: String(CLOCK_TICKS),
  clickPosition: String(CLICK_INDEX + 1),
  defaultMaxChars: inWords(DEFAULT_MOST_CHARACTERS),
  largestMaxChars: inWords(LARGEST_MOST_CHARACTERS),
  smallestMaxChars: inWords(Number(maxCharsRange[1] ?? 0)),
  defaultDepth: String(DEFAULT_DEPTH),
  shallowDepth: String((CALLS.stateShopSmall.result as { depthUsed?: number }).depthUsed ?? ''),
  listItems: String(shownItems),
  objectKeys: String(shownKeys),
  textCharacters: String(shownText),
  mostPaths,
  ranSeconds: String(NOISY_BUFFER.ranMs / 1000),
  noisyHeld: String(NOISY_BUFFER.held),
  noisyDropped: String(NOISY_BUFFER.dropped),
  exceptHeld: String(EXCEPT_BUFFER.held),
  zustand: CAPTURE.capturedWith.libraries.zustand,
};
