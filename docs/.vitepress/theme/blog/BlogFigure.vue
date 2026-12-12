<script setup lang="ts">
/**
 * A figure in an article: a picture (`src`, `alt`, `width`, `height`: the size is the shape the
 * page keeps for it before it loads, so nothing below it moves) or any component the docs
 * register (in the slot), with a caption that says what it shows. The caption is also what the
 * article's Markdown copy says in its place (`markdownCopy.ts`), so write it as a sentence.
 *
 *   <BlogFigure caption="The same click, read by the agent." src="/blog/images/x.png" alt="..." width="1200" height="700" />
 *   <BlogFigure caption="One write, and what it woke up.">
 *     <LiveStage chapter="why" />
 *   </BlogFigure>
 */
import { withBase } from 'vitepress';

withDefaults(
  defineProps<{
    caption: string;
    src?: string;
    alt?: string;
    width?: number | string;
    height?: number | string;
    /** As wide as the page's middle, past the text column, for a figure that needs the room. */
    wide?: boolean;
  }>(),
  { src: undefined, alt: '', width: undefined, height: undefined, wide: false },
);
</script>

<template>
  <figure class="rs-bfigure vp-raw" :class="{ 'is-wide': wide, 'is-picture': src !== undefined }">
    <img
      v-if="src !== undefined"
      :src="withBase(src)"
      :alt="alt"
      :width="width"
      :height="height"
      loading="lazy"
      decoding="async"
    />
    <slot v-else />
    <figcaption>{{ caption }}</figcaption>
  </figure>
</template>

<style scoped>
.rs-bfigure {
  margin: 36px 0;
}

.rs-bfigure img {
  display: block;
  width: 100%;
  height: auto;
  border: 1px solid var(--rs-border);
  border-radius: 14px;
}

.rs-bfigure figcaption {
  display: flex;
  gap: 10px;
  margin-top: 12px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--rs-text-faint);
}

.rs-bfigure figcaption::before {
  content: '';
  flex: none;
  width: 14px;
  height: 1.5px;
  margin-top: 0.7em;
  background: var(--rs-orange);
}

@media (min-width: 1280px) {
  .rs-bfigure.is-wide {
    margin-left: -48px;
    margin-right: -48px;
  }
}
</style>
