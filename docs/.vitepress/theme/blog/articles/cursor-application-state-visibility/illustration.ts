import packageJson from '../../../../../../package.json';
import { DEFAULT_MCP_HOST } from '../../../../../../src/mcp/wire';
import { TOOL_DEFINITIONS } from '../../../../../../src/mcp/toolDefinitions';
import { LINE_SUMMARIES } from '../../../components/compatibilityData';
import type { Illustration } from '../illustrations.ts';
import { FACTS } from './story.ts';
import { VISUALS } from './visuals.ts';

/** The Zustand releases the adapter's tests start from, and the ones left out. */
const zustandLine = LINE_SUMMARIES.find((line) => line.id === 'zustand');
const zustandFrom = zustandLine?.minimum ?? '';
const zustandLeftOut = (zustandLine?.exclusions ?? []).flatMap((exclusion) => exclusion.versions).join(', ');

/** The article's key, which its Markdown names its figures and visuals by: `cursor.loop`. */
export const illustration: Illustration = {
  key: 'cursor',
  facts: {
    ...FACTS,
    host: DEFAULT_MCP_HOST,
    node: /\d+/.exec(packageJson.engines.node)?.[0] ?? '',
    tools: `${TOOL_DEFINITIONS.slice(0, -1).map((tool) => tool.name).join(', ')} and ${TOOL_DEFINITIONS[TOOL_DEFINITIONS.length - 1].name}`,
    zustandFrom,
    zustandLeftOut,
  },
  visuals: VISUALS,
};
