// The run "baseline-after": the baseline interaction replayed on the cart in after/.
import { replay } from './replay.mjs';

export const play = (session) => replay(session, 'after', 'baseline');
