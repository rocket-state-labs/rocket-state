import { LINE_SUMMARIES } from '../../../components/compatibilityData';
import type { Illustration } from '../illustrations.ts';
import { FACTS } from './story.ts';
import { VISUALS } from './visuals.ts';

/** The releases of the core left out of the compatibility record, from the record's own lines. */
const excluded = (LINE_SUMMARIES.find((line) => line.id === 'tanstack-query')?.exclusions ?? []).flatMap((exclusion) => exclusion.versions);

/** The article's key, which its Markdown names its figures and visuals by: `tanstackDebug.traces`. */
export const illustration: Illustration = {
  key: 'tanstackDebug',
  facts: {
    ...FACTS,
    excludedCount: String(excluded.length),
    excludedVersions: excluded.join(' and '),
  },
  visuals: VISUALS,
};
