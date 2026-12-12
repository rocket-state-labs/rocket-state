// The run "coupon-after": the coupon interaction replayed on the cart in after/.
import { replay } from './replay.mjs';

export const play = (session) => replay(session, 'after', 'coupon');
