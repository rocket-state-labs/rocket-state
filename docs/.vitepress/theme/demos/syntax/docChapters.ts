/**
 * The chapters of the live stage a doc page can show (`<LiveStage chapter="..." />`):
 * every chapter of the home page, under the id it has there, and the one the Why
 * page shows. A Learn page shows the chapter about the thing it teaches, so what a
 * reader saw run on the home page is what they find explained here.
 */
import { CHAPTERS, type Chapter } from './chapters';
import { PROOF_CHAPTER } from './proofChapter';

export const DOC_CHAPTERS: Chapter[] = [...CHAPTERS, PROOF_CHAPTER];

/** The chapter with that id; the Why page's, where a page asks for one that does not exist. */
export function findDocChapter(chapterId: string | undefined): Chapter {
  return DOC_CHAPTERS.find((chapter) => chapter.id === chapterId) ?? PROOF_CHAPTER;
}
