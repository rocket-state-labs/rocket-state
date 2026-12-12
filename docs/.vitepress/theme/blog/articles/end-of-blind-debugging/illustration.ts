import { DEFAULT_MCP_HOST } from '../../../../../../src/mcp/wire';
import type { Illustration } from '../illustrations.ts';
import { FACTS } from './story.ts';
import { VISUALS } from './visuals.ts';

/**
 * The article's key, which its Markdown names its figures and visuals by: `eob.twoWrites`. The
 * address the server listens on is read from the server's own source, as the kit's drawings do.
 */
export const illustration: Illustration = { key: 'eob', facts: { ...FACTS, host: DEFAULT_MCP_HOST }, visuals: VISUALS };
