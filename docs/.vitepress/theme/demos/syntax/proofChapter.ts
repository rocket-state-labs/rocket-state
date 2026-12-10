/**
 * The live stage as a doc page shows it: one chapter of four lines, each of
 * which changes one thing, so the reader sees which pieces of the panel React
 * renders for it and that the rest stay still. The same stage as the home
 * page's, with the same real library under it.
 */
import type { Chapter } from './chapters';

export const PROOF_CHAPTER: Chapter = {
  id: 'proof',
  title: 'One change',
  apis: ['pod', 'usePodValue', '<Satellite>'],
  point:
    'Each line is real, and so is what flashes: a piece of the panel flashes when React renders it. The numbers count the renders since the page arrived.',
  // Every piece is in the picture: the point is which of them stay still
  parts: [
    'name',
    'log',
    'alert',
    'fuel',
    'range',
    'dock-phase',
    'dock-distance',
    'crew',
    'telemetry',
    'throttle',
  ],
  lines: [
    { text: '// Run a line. Only what read that field renders.' },
    { text: 'mission$.fuel.set((fuel) => fuel - 6);', run: ({ mission }) => mission.burn() },
    {
      text: "mission$.name.set('Artemis X');",
      run: ({ mission }) => mission.rename('Artemis X'),
      undo: { text: "mission$.name.set('Artemis IX');", run: ({ mission }) => mission.rename('Artemis IX') },
    },
    {
      text: 'mission$.crew[1].oxygen.set((oxygen) => oxygen - 4);',
      run: ({ mission }) => mission.breathe(),
    },
    {
      text: 'dock$.dispatch((type) => ({ type: type.CLOSE_IN, payload: 40 }));',
      run: ({ mission }) => mission.closeIn(),
    },
  ],
};
