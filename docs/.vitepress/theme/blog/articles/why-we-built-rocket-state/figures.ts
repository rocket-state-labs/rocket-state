import comparison from '../../../../../../benchmarks/comparison.json' with { type: 'json' };
import { TOOL_DEFINITIONS } from '../../../../../../src/mcp/toolDefinitions';
import { DEFAULT_MCP_HOST } from '../../../../../../src/mcp/wire';
import { ADAPTER_LINE_IDS, LINE_SUMMARIES } from '../../../components/compatibilityData';
import { countReleases } from '../../../hub/libraryFacts';
import { COMPONENTS, COUNTED, FIXED, screenOf } from './story.ts';

/** The rows of the article's table, by the name a figure gives them. */
const COUNT_ROWS = ['Mount', 'Fuel', 'Antenna', 'Coupon'];

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const inWords = (count: number) => NUMBER_WORDS[count] ?? String(count);

/** The figures the article's sentences read (`<Fact name="why.readOnlyTools" />`). */
export const FACTS: Record<string, string> = {
  readOnlyTools: inWords(TOOL_DEFINITIONS.filter((tool) => tool.annotations.readOnlyHint === true).length),
  toolsInWords: inWords(TOOL_DEFINITIONS.length),
  comparedLibraries: inWords(comparison.libraries.length),
  adapterReleases: countReleases(LINE_SUMMARIES.filter((line) => ADAPTER_LINE_IDS.includes(line.id))).toLocaleString('en-US'),
  host: DEFAULT_MCP_HOST,
  screenAfterFix: screenOf(FIXED, 2),
  ...Object.fromEntries(
    COUNTED.flatMap((row, index) =>
      COMPONENTS.map((component) => [`count${COUNT_ROWS[index]}${component}`, String(row.counts[component])]),
    ),
  ),
};
