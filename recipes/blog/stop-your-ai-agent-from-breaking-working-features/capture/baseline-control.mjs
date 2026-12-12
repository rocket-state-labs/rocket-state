// The run "baseline-control": the baseline interaction replayed on the cart in control/.
import { replay } from './replay.mjs';

export const play = (session) => replay(session, 'control', 'baseline');
