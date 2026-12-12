// The run "redux-mutation": one of the shop's variations (symptoms.tsx).
import '../register.mjs';

const { reduxMutation } = await import('./symptoms.tsx');

export const play = (session) => reduxMutation(session);
