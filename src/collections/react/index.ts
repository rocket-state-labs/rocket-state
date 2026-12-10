/**
 * `rocket-state/collections/react` — the switch for a React app that shows a `Map` or a
 * `Set` in `<Satellite.Each>`. It does what `enableMapsAndSets()` of
 * `rocket-state/collections` does, and registers the rows of `<Satellite.Each>` over a
 * `Map` or a `Set` (`renderEntryRows.ts`, `entryRows.ts`): an app that lists no `Map`
 * ships none of them, and `rocket-state/react` asks one field of `collectionHooks` for them.
 */
import { enableMapsAndSets as enableMapAndSetPods } from '../index';
import { collectionHooks } from '../../values';
import { useEntryRows } from './renderEntryRows';

/**
 * Makes a pod that holds a `Map` or a `Set` a pod of its entries, as
 * `enableMapsAndSets()` of `rocket-state/collections` does, and lets `<Satellite.Each>`
 * list one: `<Satellite.Each pod={users$}>{(user$, id) => ...}</Satellite.Each>`. Call it
 * once, before the first such pod is read; calling it again changes nothing.
 */
export function enableMapsAndSets(): void {
  enableMapAndSetPods();
  collectionHooks.renderEntryRows = useEntryRows as (
    podNode: never,
    pod: object,
    rowRenderer: never,
  ) => unknown;
}
