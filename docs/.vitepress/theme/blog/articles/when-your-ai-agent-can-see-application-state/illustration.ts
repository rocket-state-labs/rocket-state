import { DEFAULT_MCP_HOST } from '../../../../../../src/mcp/wire';
import type { Illustration } from '../illustrations.ts';
import { FACTS } from './story.ts';
import { VISUALS } from './visuals.ts';

/** The article's key, which its Markdown names its figures and visuals by: `see.places`. */
export const illustration: Illustration = {
  key: 'see',
  facts: { ...FACTS, host: DEFAULT_MCP_HOST },
  visuals: VISUALS,
};
