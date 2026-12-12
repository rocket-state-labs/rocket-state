/**
 * What `docs/scripts/build-page-copies.mjs` needs of the theme to write every page's Markdown copy,
 * in one module it bundles for Node with the site's aliases.
 */
export { COMPONENT_FORMS } from './componentForms.ts';
export { homeMarkdown } from './homeMarkdown.ts';
export { siteRenderer } from './siteRenderer.ts';
export { BLOCK_FIGURES, INLINE_FIGURES } from './figureMarkdown.ts';
export { readFact } from '../blog/facts.ts';
export { visualIds, visualOf } from '../blog/articles/illustrations.ts';
