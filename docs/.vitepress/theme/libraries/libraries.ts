/**
 * The state libraries the site documents, in the order every picker shows them: Rocket State
 * first, then each library an adapter serves. One list, so that the home page's icon row, its
 * code section, the Libraries page and each library's own pages cannot name different sets.
 *
 * Redux and Redux Toolkit are one entry (one adapter, one set of pages), and so are XState and
 * XState Store, and the three majors of Legend-State.
 */
export interface SiteLibrary {
  /** The id in addresses (`/libraries/<id>/`), in class names and in data attributes. */
  id: string;
  /** The name as its own project writes it. */
  name: string;
  /** The id `<LibraryLogo>` draws the logo of. */
  logo: string;
  /** The entry point an app imports, as it is typed. */
  entry: string;
  /** The first page of the library's documentation. */
  link: string;
}

export const LIBRARIES: readonly SiteLibrary[] = [
  { id: 'rocket', name: 'Rocket State', logo: 'rocket', entry: 'rocket-state', link: '/learn/quickstart' },
  { id: 'redux', name: 'Redux', logo: 'redux', entry: 'rocket-state/adapters/redux', link: '/libraries/redux/' },
  { id: 'zustand', name: 'Zustand', logo: 'zustand', entry: 'rocket-state/adapters/zustand', link: '/libraries/zustand/' },
  { id: 'mobx', name: 'MobX', logo: 'mobx', entry: 'rocket-state/adapters/mobx', link: '/libraries/mobx/' },
  { id: 'valtio', name: 'Valtio', logo: 'valtio', entry: 'rocket-state/adapters/valtio', link: '/libraries/valtio/' },
  { id: 'jotai', name: 'Jotai', logo: 'jotai', entry: 'rocket-state/adapters/jotai', link: '/libraries/jotai/' },
  { id: 'recoil', name: 'Recoil', logo: 'recoil', entry: 'rocket-state/adapters/recoil', link: '/libraries/recoil/' },
  { id: 'legend-state', name: 'Legend-State', logo: 'legend', entry: 'rocket-state/adapters/legend-state', link: '/libraries/legend-state/' },
  { id: 'xstate', name: 'XState', logo: 'xstate', entry: 'rocket-state/adapters/xstate', link: '/libraries/xstate/' },
  { id: 'tanstack-query', name: 'TanStack Query', logo: 'tanstackQuery', entry: 'rocket-state/adapters/tanstack-query', link: '/libraries/tanstack-query/' },
  { id: 'react', name: 'React hooks', logo: 'react', entry: 'rocket-state/adapters/react', link: '/libraries/react/' },
];

/** The library with this id. An id that names none is a mistake of the caller's: it throws. */
export function libraryOf(id: string): SiteLibrary {
  const library = LIBRARIES.find((candidate) => candidate.id === id);
  if (library === undefined) {
    throw new Error(`No library is called "${id}"`);
  }
  return library;
}
