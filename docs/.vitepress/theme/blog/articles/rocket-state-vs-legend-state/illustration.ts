import type { Illustration } from '../illustrations.ts';
import { FACTS } from './figures.ts';
import { VISUALS } from './visuals.ts';

/** The article's key, which its Markdown names its figures and visuals by: `legend.writes`. */
export const illustration: Illustration = { key: 'legend', facts: FACTS, visuals: VISUALS };
