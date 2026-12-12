// The run "usestate-mutation": one of the shop's variations (symptoms.tsx).
import '../register.mjs';

const { useStateMutation } = await import('./symptoms.tsx');

export const play = (session) => useStateMutation(session);
