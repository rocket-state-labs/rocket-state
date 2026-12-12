// The run "baseline-before": the baseline interaction replayed on the cart in before/.
import { replay } from './replay.mjs';

export const play = (session) => replay(session, 'before', 'baseline');
