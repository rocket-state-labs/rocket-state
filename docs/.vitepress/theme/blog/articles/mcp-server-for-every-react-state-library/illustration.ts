import type { Illustration } from '../illustrations.ts';
import { FACTS } from './figures.ts';
import { VISUALS } from './visuals.ts';

/** The article's key, which its Markdown names its figures and visuals by: `elevenstores.shape`. */
export const illustration: Illustration = { key: 'elevenstores', facts: FACTS, visuals: VISUALS };
