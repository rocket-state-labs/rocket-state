/**
 * The live stage of Valtio's pages, as its worker runs it: the shop of `valtioShop.ts` (a
 * Valtio `proxy()` and the real `reportValtioProxy()`) and a session of its own (`runStage`).
 * Valtio's vanilla proxy needs no DOM, so the whole app lives here, beside its session.
 */
import { runStage } from '../../hub/stage/runStage';
import { createValtioShop } from './valtioShop';

runStage({ sessionName: 'Orbit Supply', createApp: createValtioShop });
