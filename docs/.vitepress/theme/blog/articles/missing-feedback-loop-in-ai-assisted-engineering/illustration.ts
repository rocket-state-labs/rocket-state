import { LINE_SUMMARIES } from '../../../components/compatibilityData';
import { countReleases } from '../../../hub/libraryFacts';
import type { Illustration } from '../illustrations.ts';
import { FACTS } from './story.ts';
import { VISUALS } from './visuals.ts';

/** The releases the adapters' libraries were tested on, React's own left out (`releases.react`). */
const adapterReleases = countReleases(LINE_SUMMARIES.filter((line) => line.id !== 'react')).toLocaleString('en-US');

/** The article's key, which its Markdown names its figures and visuals by: `loop.faults`. */
export const illustration: Illustration = {
  key: 'loop',
  facts: { ...FACTS, adapterReleases },
  visuals: VISUALS,
};
