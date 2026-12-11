import { ref } from 'vue';
import { libraryOf } from './libraries';

/**
 * The library the visitor picked, anywhere on the site: an icon of the home page's row, a tab
 * of its code section. `undefined` until they pick one, so that a part of the page that moves
 * on by itself (the hero's replay goes from library to library) never changes what another
 * part shows: only a click does.
 *
 * It is kept for the visit, not stored: a new visit opens on Rocket State.
 */
export const pickedLibraryId = ref<string>();

/** Makes `id` the picked library, for every part of the page that follows the pick. */
export function pickLibrary(id: string): void {
  pickedLibraryId.value = libraryOf(id).id;
}
