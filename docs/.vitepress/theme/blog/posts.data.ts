import { defineLoader } from 'vitepress';
import { loadPosts } from '../../blogPosts.ts';
import type { BlogPost } from './posts.ts';

/**
 * The articles, for the blog's pages: read at build time (and again on the dev server whenever an
 * article changes), drafts left out of a production build. The pages import `data` from here.
 */
declare const data: BlogPost[];
export { data };

export default defineLoader({
  watch: ['../../../blog/*.md'],
  load: () => loadPosts(),
});
