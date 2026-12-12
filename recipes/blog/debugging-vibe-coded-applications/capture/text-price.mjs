// The run "text-price": one of the shop's variations (symptoms.tsx).
import '../register.mjs';

const { textPrice } = await import('./symptoms.tsx');

export const play = (session) => textPrice(session);
