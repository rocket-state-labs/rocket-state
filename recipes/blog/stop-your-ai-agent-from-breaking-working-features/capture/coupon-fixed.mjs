// The run "coupon-fixed": the coupon interaction replayed on the cart in fixed/.
import { replay } from './replay.mjs';

export const play = (session) => replay(session, 'fixed', 'coupon');
