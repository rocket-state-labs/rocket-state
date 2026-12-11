import { atom, type Atom } from 'jotai/vanilla';

/**
 * `atomFamily()`, as Jotai's two packages make it. Neither is imported by name: `jotai/utils`
 * has it only up to Jotai 2.20, with `getParams()` and `unstable_listen()` from 2.9.2, and
 * the `jotai-family` package is the one Jotai 3 points to.
 */
export type AtomFamilyMaker = <Param, Member extends Atom<unknown>>(
  initializeAtom: (param: Param) => Member,
  areEqual?: (first: Param, second: Param) => boolean,
) => {
  (param: Param): Member;
  getParams(): Iterable<Param>;
  unstable_listen(
    listener: (event: { type: 'CREATE' | 'REMOVE'; param: Param; atom: Member }) => void,
  ): () => void;
  remove(param: Param): void;
  setShouldRemove(shouldRemove: ((createdAt: number, param: Param) => boolean) | null): void;
};

/** The `atomFamily()` of `jotai/utils` the installed Jotai has, if it has one. */
async function loadUtilitiesFamily(): Promise<AtomFamilyMaker | undefined> {
  const utilities: Record<string, unknown> = await import('jotai/vanilla/utils');
  return utilities.atomFamily as AtomFamilyMaker | undefined;
}

/** The `atomFamily()` of `jotai-family`, where it is installed. */
async function loadFamilyPackage(): Promise<AtomFamilyMaker | undefined> {
  // (A name in a variable: the package is not installed with every release of Jotai)
  const packageName = 'jotai-family';
  const familyPackage = (await import(/* @vite-ignore */ packageName).catch(() => undefined)) as
    { atomFamily?: AtomFamilyMaker } | undefined;
  return familyPackage?.atomFamily;
}

/** `true` for a family maker whose families can list their members. */
const canList = (makeFamily: AtomFamilyMaker | undefined): boolean =>
  typeof makeFamily?.(() => atom(0)).getParams === 'function';

const utilitiesFamily = await loadUtilitiesFamily();
const familyPackage = await loadFamilyPackage();

/** Every `atomFamily()` installed whose families can list their members, by where it is from. */
export const listingFamilyMakers = (
  [
    ['jotai-family', familyPackage],
    ['jotai/utils', utilitiesFamily],
  ] as Array<[string, AtomFamilyMaker | undefined]>
).filter((source): source is [string, AtomFamilyMaker] => canList(source[1]));

/** The `atomFamily()` of `jotai/utils` before Jotai 2.9.2, which cannot list its members. */
export const familyMakerThatCannotList =
  utilitiesFamily !== undefined && !canList(utilitiesFamily) ? utilitiesFamily : undefined;
