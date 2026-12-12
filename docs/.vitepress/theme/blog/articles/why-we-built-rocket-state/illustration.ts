import type { Illustration } from '../illustrations.ts';
import { FACTS } from './figures.ts';
import { VISUALS } from './visuals.ts';

/** The article's key, which its Markdown names its figures and visuals by: `why.chain`. */
export const illustration: Illustration = { key: 'why', facts: FACTS, visuals: VISUALS };
