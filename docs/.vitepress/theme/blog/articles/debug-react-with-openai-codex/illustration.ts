import packageJson from '../../../../../../package.json';
import { TOOL_DEFINITIONS } from '../../../../../../src/mcp/toolDefinitions';
import type { Illustration } from '../illustrations.ts';
import { FACTS } from './story.ts';
import { VISUALS } from './visuals.ts';

/** How many of the server's tools say they only read: `readOnlyHint` in their annotations. */
const readOnly = TOOL_DEFINITIONS.filter((tool) => tool.annotations.readOnlyHint === true).length;

/** The longest single wait_for_event, from the most its `timeoutMs` takes: `30 seconds`. */
const waitTool = TOOL_DEFINITIONS.find((tool) => tool.name === 'wait_for_event');
const longest = (waitTool?.inputSchema.properties as Record<string, { maximum?: number }> | undefined)?.timeoutMs?.maximum ?? 0;

/** The article's key, which its Markdown names its figures and visuals by: `codex.tree`. */
export const illustration: Illustration = {
  key: 'codex',
  facts: {
    ...FACTS,
    nodeMinimum: /\d+/.exec(packageJson.engines.node)?.[0] ?? '',
    readOnly: String(readOnly),
    longestWait: `${longest / 1000} seconds`,
  },
  visuals: VISUALS,
};
