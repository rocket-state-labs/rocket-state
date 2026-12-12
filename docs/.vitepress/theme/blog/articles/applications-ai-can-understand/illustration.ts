import { DEFAULT_MOST_CHARACTERS } from '../../../../../../src/mcp/budget';
import { LINE_SUMMARIES } from '../../../components/compatibilityData';
import { countReleases } from '../../../hub/libraryFacts';
import type { Illustration } from '../illustrations.ts';
import { FACTS } from './story.ts';
import { VISUALS } from './visuals.ts';

/**
 * The article's key, which its Markdown names its figures and visuals by: `aiapp.timeline`. Beside
 * the capture's figures: the size a result is cut to, read from the server's source, and the
 * releases tested of every library but React, read from `compatibility/verified.json`.
 */
export const illustration: Illustration = {
  key: 'aiapp',
  facts: {
    ...FACTS,
    maxChars: DEFAULT_MOST_CHARACTERS.toLocaleString('en-US'),
    librariesReleases: countReleases(LINE_SUMMARIES.filter((line) => line.id !== 'react')).toLocaleString('en-US'),
  },
  visuals: VISUALS,
};
