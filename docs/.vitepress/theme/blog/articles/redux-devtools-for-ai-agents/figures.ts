import { DEFAULT_MOST_CHARACTERS, LARGEST_MOST_CHARACTERS } from '../../../../../../src/mcp/budget';
import { FACTS as FROM_CAPTURE } from './story.ts';

/**
 * The figures the article's sentences read (`<Fact name="reduxagent.resultBudget" />`): the
 * capture's, and the server's default budget for a result, read from its source. Kept apart from
 * the story, which the cover reads in Node.
 */
export const FACTS: Record<string, string> = {
  ...FROM_CAPTURE,
  resultBudget: DEFAULT_MOST_CHARACTERS.toLocaleString('en-US'),
  resultBudgetLargest: LARGEST_MOST_CHARACTERS.toLocaleString('en-US'),
};
