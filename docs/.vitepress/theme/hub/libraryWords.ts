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

/** One fact of `<HubHero>`'s band: a few words, and a sentence under them. */
export interface HeroFact {
  title: string;
  text: string;
}

/**
 * The facts of a library's hero that are not the same for every library, said once. The first
 * fact (its releases) has a title made from the count of releases tested; its sentence may be
 * the library's own, with `{ranges}` where the tested ranges go. The second (what a production
 * build carries) is the library's own where the shared one is not true of it. What is not said
 * here is the shared fact.
 */
interface LibraryHeroFacts {
  releasesText?: string;
  production?: HeroFact;
}

const HERO_FACTS: Readonly<Record<string, LibraryHeroFacts>> = {
  // React's hooks are the app's own state: a production build keeps them, as React's own when
  // they are given no label, and none of the session (a production bundle of an app that turns
  // the session on behind the check holds no sender: measured on 2026-12-11)
  react: {
    production: {
      title: 'Your hooks, without the session',
      text:
        "Behind a NODE_ENV check, a production build keeps the hooks, each React's own without a label, and none of the session or its sender.",
    },
  },
  // Recoil is archived: its last release is tested, and no new one will come
  recoil: {
    releasesText: '{ranges}: every release Recoil published, the last one included.',
  },
};

const SHARED_RELEASES_TEXT = '{ranges}: every one, and each new one the day it is published.';
const SHARED_PRODUCTION: HeroFact = {
  title: 'Development only',
  text: 'Behind a NODE_ENV check, a production build carries none of it.',
};

/** The hero's first two facts for a library: its own where it has them, the shared ones otherwise. */
export function heroFactsOf(libraryId: string, ranges: string): { releasesText: string; production: HeroFact } {
  const own = HERO_FACTS[libraryId] ?? {};
  return {
    releasesText: (own.releasesText ?? SHARED_RELEASES_TEXT).replace('{ranges}', ranges),
    production: own.production ?? SHARED_PRODUCTION,
  };
}
