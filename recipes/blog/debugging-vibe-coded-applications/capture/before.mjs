// The run "before": the shop as it was built, one click.
import '../register.mjs';

const { App } = await import('../Shop.before.tsx');
const { clickAdd } = await import('./click.tsx');

export const play = (session) => clickAdd(session, App);
