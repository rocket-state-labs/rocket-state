<script setup lang="ts">
/**
 * The foot of every page of the blog: the home page's own footer, whose lists are the site's
 * navigation. (A doc page keeps VitePress's line; the blog wears the home page's header, and so
 * its footer too.) It is also what marks a page of the blog as having run.
 */
import { onMounted } from 'vue';
import LandingFooter from '../landing/LandingFooter.vue';
import { useBlog } from './useBlog.ts';

const { isBlogPage } = useBlog();

// The page has run and its header bar knows where it is: from now on the bar may move
// (`styles/blog.css`, "The header bar, before the page has run")
onMounted(() => {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => document.documentElement.classList.add('rs-blog-live'));
  });
});
</script>

<template>
  <div v-if="isBlogPage" class="rs-bfooter">
    <LandingFooter />
  </div>
</template>

<style scoped>
/* The footer's measures, as the home page sets them for it */
.rs-bfooter {
  --rs-landing-width: 1264px;
  --rs-gutter: 32px;
}

@media (max-width: 560px) {
  .rs-bfooter {
    --rs-gutter: 20px;
  }
}
</style>
