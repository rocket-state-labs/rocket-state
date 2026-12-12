import type { Illustration } from '../illustrations.ts';
import { FACTS } from './story.ts';
import { VISUALS } from './visuals.ts';

/** The article's key, which its Markdown names its figures and visuals by: `blind.timeline`. */
export const illustration: Illustration = { key: 'blind', facts: FACTS, visuals: VISUALS };
