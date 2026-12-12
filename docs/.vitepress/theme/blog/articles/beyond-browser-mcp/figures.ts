import { TOOL_DEFINITIONS } from '../../../../../../src/mcp/toolDefinitions';
import packageJson from '../../../../../../package.json' with { type: 'json' };
import { FACTS as SESSION_FACTS } from './story.ts';

/**
 * The article's figures: the session's (`story.ts`) and the server's, read from the repository:
 * how many of its tools read and how many start and stop its listening, and the Node it needs. The
 * cover, drawn in Node without the site's aliases, imports `story.ts` alone.
 */
const controlsListening = (name: string) => /_server$/.test(name);
const minimumNode = /(\d+)/.exec(packageJson.engines.node)?.[1] ?? '';

export const FACTS: Record<string, string> = {
  ...SESSION_FACTS,
  readingTools: String(TOOL_DEFINITIONS.filter((tool) => !controlsListening(tool.name)).length),
  listeningTools: String(TOOL_DEFINITIONS.filter((tool) => controlsListening(tool.name)).length),
  minimumNode,
};
