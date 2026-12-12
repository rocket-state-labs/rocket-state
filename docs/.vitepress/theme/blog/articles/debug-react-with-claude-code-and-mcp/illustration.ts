import packageJson from '../../../../../../package.json';
import type { Illustration } from '../illustrations.ts';
import { FACTS } from './story.ts';
import { VISUALS } from './visuals.ts';

/** The oldest Node the package supports, from `engines` in package.json: `18`. */
const node = /\d+/.exec(packageJson.engines.node)?.[0] ?? '';

/** The article's key, which its Markdown names its figures and visuals by: `cc.events`. */
export const illustration: Illustration = {
  key: 'cc',
  facts: { ...FACTS, node },
  visuals: VISUALS,
};
