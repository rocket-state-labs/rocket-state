/**
 * The tests of persistence and of `restorePods()`, run once more with
 * `enableMapsAndSets()` on: with the switch, persistence finds the place of a pod by a
 * walk of the switch's own (`collections/collectionPersist.ts`), which must do for every
 * value that holds no `Map` exactly what the walk of `persist.ts` does. (Their files
 * register their tests here as they load; Vitest gives this file a module registry of
 * its own, so the switch is on for them here only.)
 */
import { enableMapsAndSets } from '../src/collections';

enableMapsAndSets();

await import('./persist.test');
await import('./persist.edges.test');
await import('./persist.audit.test');
await import('./persist.listWrites.test');
await import('./persist.values.test');
await import('./persist.option.test');
await import('./restorePods.keep.test');
await import('./core.audit.resets.test');
