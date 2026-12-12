import type { Illustration } from '../illustrations.ts';
import { FACTS } from './story.ts';
import { VISUALS } from './visuals.ts';

/** The article's key, which its Markdown names its figures and visuals by: `mcpservers.stuck`. */
export const illustration: Illustration = { key: 'mcpservers', facts: FACTS, visuals: VISUALS };
