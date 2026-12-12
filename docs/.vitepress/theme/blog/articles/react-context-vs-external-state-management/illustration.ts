import type { Illustration } from '../illustrations.ts';
import { FACTS } from './story.ts';
import { VISUALS } from './visuals.ts';

/** The article's key, which its Markdown names its figures and visuals by: `reactContext.setups`. */
export const illustration: Illustration = { key: 'reactContext', facts: FACTS, visuals: VISUALS };
