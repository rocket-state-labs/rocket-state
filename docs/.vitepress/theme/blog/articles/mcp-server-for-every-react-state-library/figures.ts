import { TOOL_DEFINITIONS } from '../../../../../../src/mcp/toolDefinitions';
import { LINE_SUMMARIES, listInWords } from '../../../components/compatibilityData';
import { countReleases } from '../../../hub/libraryFacts';
import { CAPTURE, MATCHES, releaseLabel } from './story.ts';

/**
 * The figures the article's sentences read (`<Fact name="elevenstores.matches" />`): from the
 * capture, from the release record (`compatibility/verified.json` and the lines it follows) and
 * from the server's own list of tools. Kept apart from the story, which the cover reads in Node.
 */
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const inWordsSmall = (count: number) => WORDS[count] ?? String(count);

/** The tools that switch the server's listening; every other tool reads. */
const SWITCHES = TOOL_DEFINITIONS.filter((tool) => /^(start|stop)_server$/.test(tool.name));

/** The releases left out of the record, with the libraries they belong to. */
const leftOut = LINE_SUMMARIES.filter((line) => line.exclusions.length > 0).map(
  (line) => `${line.name} ${listInWords(line.exclusions.flatMap((exclusion) => exclusion.versions))}`,
);

export const FACTS: Record<string, string> = {
  release: releaseLabel(CAPTURE.capturedWith.release),
  node: CAPTURE.capturedWith.node,
  matches: inWordsSmall(MATCHES.length),
  adapterReleases: countReleases(LINE_SUMMARIES.filter((line) => line.id !== 'react')).toLocaleString('en-US'),
  leftOut: leftOut.join('; '),
  toolsRead: inWordsSmall(TOOL_DEFINITIONS.length - SWITCHES.length),
  toolsSwitch: inWordsSmall(SWITCHES.length),
};
