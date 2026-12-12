// The run "fixed": the same click on the shop after the fix.
import '../register.mjs';

const { App } = await import('../Shop.tsx');
const { clickAdd } = await import('./click.tsx');

export const play = (session) => clickAdd(session, App);
