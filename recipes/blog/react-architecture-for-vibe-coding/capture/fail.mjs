// The run "fail": the slice in jsdom and the agent's calls (capture/session.tsx).
import '../register.mjs';

const { playShop } = await import('./session.tsx');

export const play = (session) => playShop(session, 'fail');
