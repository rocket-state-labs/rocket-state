// The run "own-store": one of the shop's variations (symptoms.tsx).
import '../register.mjs';

const { ownStore } = await import('./symptoms.tsx');

export const play = (session) => ownStore(session);
