// The run "crash": the app keeps its own last-resort handler.
import { crash } from './crash.mjs';

export const play = (session) => crash(session, 'app.ts');
