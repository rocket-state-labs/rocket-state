import type { Illustration } from '../illustrations.ts';
import { FACTS } from './figures.ts';
import { VISUALS } from './visuals.ts';

/** The article's key, which its Markdown names its figures and visuals by: `rtk.console`. */
export const illustration: Illustration = { key: 'rtk', facts: FACTS, visuals: VISUALS };
