<script setup lang="ts">
/**
 * An article's visual, by the id its Markdown names it with: `<BlogVisual id="blind.timeline" />`.
 * The data are the article's own (`theme/blog/articles/`); the kind decides the drawing. It rises
 * in the first time it is scrolled to, as the home page's sections do (`landing/useReveal.ts`),
 * and only where scripts run: the first frame is in the page's HTML, at its final size.
 *
 * A drawing of the article's own (`kind: 'drawing'`) is a component in its folder, found by its
 * file name: `articles/<slug>/<Name>.vue`. It is given the visual's data and draws itself in
 * `StepFrame`.
 */
const OWN_DRAWINGS = import.meta.glob<{ default: Component }>('../articles/*/*.vue', { eager: true });
import { computed, ref, type Component } from 'vue';
import { useReveal } from '../../landing/useReveal';
import { articleSlugOf, visualOf } from '../articles/illustrations.ts';
import BlogConsole from './BlogConsole.vue';
import BlogFlow from './BlogFlow.vue';
import BlogMatrix from './BlogMatrix.vue';
import BlogTimeline from './BlogTimeline.vue';

const props = defineProps<{ id: string }>();

const data = computed(() => {
  const found = visualOf(props.id);
  if (found === undefined) throw new Error(`No article has a visual called "${props.id}"`);
  return found;
});

const ownDrawing = computed(() => {
  if (data.value.kind !== 'drawing') return undefined;
  const found = OWN_DRAWINGS[`../articles/${articleSlugOf(props.id)}/${data.value.component}.vue`];
  if (found === undefined) throw new Error(`The visual "${props.id}" names ${data.value.component}.vue, which its article's folder does not have`);
  return found.default;
});

const root = ref<HTMLElement>();
const { isRevealed, wasSeenBefore } = useReveal(`blog-visual-${props.id}`, root);
</script>

<template>
  <div ref="root" class="bv-visual rs-reveal" :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }" :data-kind="data.kind">
    <div class="rs-rise">
      <BlogMatrix v-if="data.kind === 'matrix'" :data="data" />
      <BlogTimeline v-else-if="data.kind === 'timeline'" :data="data" />
      <BlogConsole v-else-if="data.kind === 'console'" :data="data" />
      <BlogFlow v-else-if="data.kind === 'flow'" :data="data" />
      <component :is="ownDrawing" v-else :data="data" />
    </div>
  </div>
</template>
