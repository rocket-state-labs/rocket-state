<script setup lang="ts">
/**
 * The foot of every page of the blog: the home page's own footer, whose lists are the site's
 * navigation. (A doc page keeps VitePress's line; the blog wears the home page's header, and so
 * its footer too.)
 */
import LandingFooter from '../landing/LandingFooter.vue';
import { useBlog } from './useBlog.ts';

const { isBlogPage } = useBlog();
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
