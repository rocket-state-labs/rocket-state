<script setup lang="ts">
/**
 * One chapter of the home page's live stage on a doc page: the code of the chapter
 * in the editor, and under it the mission panel, which is that code running with
 * the real library. A line with a run button is a statement; what React renders
 * for it flashes. React is loaded in the browser only, when the reader comes near.
 *
 *     <LiveStage chapter="lists" />
 *
 * The ids are the home page's: hold, lists, react, async, actions, bring, why
 * (and proof, the four lines of the Why page).
 *
 * A page with an app of its own on the stage names the demo instead, and says how
 * many lines its code has: `<LiveStage demo="quickstart" :lines="6" />`.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { findDocChapter } from '../demos/syntax/docChapters';

const props = defineProps<{ chapter?: string; demo?: string; lines?: number }>();

const container = ref<HTMLElement>();
const hasFailed = ref(false);
let unmountStage: (() => void) | undefined;
let observer: IntersectionObserver | undefined;

/**
 * Room for the chapter before React arrives, so the page under it does not move:
 * the editor's bar and lines, the sentence under them, and the panel.
 */
const minimumHeight = computed(() => {
  const lineCount = props.lines ?? findDocChapter(props.chapter).lines.length;
  return `${lineCount * 21 + 560}px`;
});

async function mountStage(): Promise<void> {
  try {
    const { mountDemo } = await import('../demos/mount');
    if (container.value !== undefined) {
      unmountStage = mountDemo(props.demo ?? 'chapter', container.value, { chapterId: props.chapter });
    }
  } catch (error) {
    hasFailed.value = true;
    console.error(error);
  }
}

onMounted(() => {
  if (container.value === undefined || typeof IntersectionObserver === 'undefined') {
    void mountStage();
    return;
  }
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer?.disconnect();
        void mountStage();
      }
    },
    { rootMargin: '500px' },
  );
  observer.observe(container.value);
});

onBeforeUnmount(() => {
  observer?.disconnect();
  unmountStage?.();
});
</script>

<template>
  <div ref="container" class="rs-visual vp-raw rs-bay rs-live-stage" :style="{ minHeight: minimumHeight }">
    <p v-if="hasFailed">The live panel could not start in this browser.</p>
  </div>
</template>
