/**
 * What each library calls the thing its adapter reports, in a few words, for every part of the
 * site that names it: the first node of `<HubHero>` today; the Libraries page and the home page
 * can say it the same way. By the ids of `LIBRARIES` (`libraries/libraries.ts`).
 */
const REPORTED_THINGS: Readonly<Record<string, string>> = {
  rocket: 'your pods, as they are',
  redux: 'your store, as it is',
  zustand: 'your store, as it is',
  mobx: 'your observables, as they are',
  valtio: 'your proxies, as they are',
  jotai: 'your atoms, as they are',
  recoil: 'your atoms, as they are',
  'legend-state': 'your observables, as they are',
  xstate: 'your actors, as they are',
  'tanstack-query': 'your query client, as it is',
  react: 'your components, as they are',
};

/** What the library calls what is reported: `your atoms, as they are`. */
export function reportedThingOf(libraryId: string): string {
  return REPORTED_THINGS[libraryId] ?? 'your state, as it is';
}
