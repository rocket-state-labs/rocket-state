// The run "baseline-fixed": the baseline interaction replayed on the cart in fixed/.
import { replay } from './replay.mjs';

export const play = (session) => replay(session, 'fixed', 'baseline');
