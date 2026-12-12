import { LINE_SUMMARIES } from '../../../components/compatibilityData';
import type { Illustration } from '../illustrations.ts';
import { FACTS } from './story.ts';
import { VISUALS } from './visuals.ts';

/** The releases of XState Store left out of the compatibility record, from the record's own lines. */
const storeExcluded = (LINE_SUMMARIES.find((line) => line.id === 'xstate-store')?.exclusions ?? []).flatMap((exclusion) => exclusion.versions);

/** The article's key, which its Markdown names its figures and visuals by: `xstateDebug.timeline`. */
export const illustration: Illustration = {
  key: 'xstateDebug',
  facts: { ...FACTS, storeExcluded: storeExcluded.join(' and ') },
  visuals: VISUALS,
};
