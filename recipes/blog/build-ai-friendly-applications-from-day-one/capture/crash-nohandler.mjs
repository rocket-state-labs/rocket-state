// The run "crash-nohandler": the app has no handler of its own.
import { crash } from './crash.mjs';

export const play = (session) => crash(session, 'app-nohandler.ts');
