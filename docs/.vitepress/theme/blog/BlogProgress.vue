<script setup lang="ts">
/**
 * How far into an article the reader is: a thin orange line along the top of the window, as long
 * as the share of the article's text above the bottom of the screen. It follows the scroll, it
 * does not play, so it stays for a reader who asked for less motion. Drawn on articles only.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useBlog } from './useBlog.ts';

const { isArticle, path } = useBlog();
const progress = ref(0);
let frame = 0;

function measure(): void {
  frame = 0;
  const text = document.querySelector('.rs-blog-article .VPDoc .content-container');
  if (text === null) {
    progress.value = 0;
    return;
  }
  // Nothing is read while the text's top is below the header bar; all of it once its last line
  // has come up to the bottom of the window
  const box = text.getBoundingClientRect();
  const barHeight = document.querySelector('.VPNav')?.getBoundingClientRect().height ?? 0;
  const travelled = barHeight - box.top;
  const distance = box.height - window.innerHeight + barHeight;
  progress.value = Math.min(1, Math.max(0, travelled / Math.max(1, distance)));
}

function schedule(): void {
  if (frame === 0) frame = requestAnimationFrame(measure);
}

onMounted(() => {
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  schedule();
});

watch(path, schedule, { flush: 'post' });

onBeforeUnmount(() => {
  window.removeEventListener('scroll', schedule);
  window.removeEventListener('resize', schedule);
  cancelAnimationFrame(frame);
});
</script>

<template>
  <div v-if="isArticle" class="rs-bprogress" aria-hidden="true">
    <div class="rs-bprogress-line" :style="{ transform: `scaleX(${progress})` }" />
  </div>
</template>

<style scoped>
.rs-bprogress {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 100;
  height: 3px;
  pointer-events: none;
}

.rs-bprogress-line {
  height: 100%;
  transform-origin: 0 50%;
  background: linear-gradient(90deg, var(--rs-orange), var(--rs-orange-light));
  box-shadow: 0 0 12px rgba(246, 130, 31, 0.55);
  will-change: transform;
}
</style>
