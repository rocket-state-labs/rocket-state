<script setup lang="ts">
/**
 * An article's cover (or a topic's). The drawing is `drawCover`'s, from the slug and the topic's
 * motif. In a card it is the picture file `pnpm docs:blog-images` wrote from that same markup
 * (`/blog/covers/<slug>.svg`), loaded when it nears the screen; in a header it is the markup
 * itself, in the page, where the site's styles move it (`styles/blog.css`, "Covers that move")
 * unless the reader asked for less motion. An article that names a component of its own as its
 * cover (`cover: { component: ... }`) is drawn by that component instead.
 *
 * An article with a cover of its own (`articles/covers.ts`) is always its picture file, in a card
 * and in a header alike: the story's animation is inside the file, so it plays the same in both,
 * and its styles stay inside it.
 */
import { withBase } from 'vitepress';
import { computed } from 'vue';
import type { CoverMotif } from './cover/composition.ts';
import { COVER_HEIGHT, COVER_WIDTH, drawCover } from './cover/drawCover.ts';
import { ARTICLE_COVERS } from './articles/covers.ts';
import { coverPath } from './site.ts';

const props = withDefaults(
  defineProps<{
    slug: string;
    motif: CoverMotif;
    variant?: number;
    /** A component the theme registers, drawn in place of the cover. */
    component?: string;
    /** In the page as markup (a header), or as a picture file (a card). */
    isInline?: boolean;
    /** The first picture a reader sees: fetched at once, not when it nears the screen. */
    isEager?: boolean;
  }>(),
  { variant: undefined, component: undefined, isInline: false, isEager: false },
);

const hasOwnCover = computed(() => props.slug in ARTICLE_COVERS);
const isDrawnInPage = computed(() => props.isInline && !hasOwnCover.value);

const markup = computed(() =>
  isDrawnInPage.value ? drawCover({ slug: props.slug, motif: props.motif, variant: props.variant }) : '',
);
</script>

<template>
  <div class="rs-bcover" :data-motif="motif">
    <component :is="component" v-if="component !== undefined" />
    <div v-else-if="isDrawnInPage" class="rs-bcover-art" v-html="markup" />
    <img
      v-else
      class="rs-bcover-art"
      :src="withBase(coverPath(slug))"
      :width="COVER_WIDTH"
      :height="COVER_HEIGHT"
      alt=""
      :loading="isEager || isInline ? 'eager' : 'lazy'"
      :fetchpriority="isEager || isInline ? 'high' : 'auto'"
      decoding="async"
    />
  </div>
</template>

<style scoped>
/* The cover keeps its shape before anything is drawn in it: nothing below it moves */
.rs-bcover {
  position: relative;
  aspect-ratio: 1200 / 630;
  overflow: hidden;
  background: var(--rs-panel);
}

.rs-bcover-art,
.rs-bcover-art :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
