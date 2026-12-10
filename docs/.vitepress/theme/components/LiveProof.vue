<script setup lang="ts">
/**
 * The home page's live stage on a doc page: the library running, four lines to
 * run, and the panel showing which pieces React renders for each. React is
 * loaded in the browser only, when the reader comes near.
 */
import { onBeforeUnmount, onMounted, ref } from 'vue';

const container = ref<HTMLElement>();
const hasFailed = ref(false);
let unmountStage: (() => void) | undefined;
let observer: IntersectionObserver | undefined;

async function mountStage(): Promise<void> {
  try {
    const { mountDemo } = await import('../demos/mount');
    if (container.value !== undefined) {
      unmountStage = mountDemo('proof', container.value);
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
  <div ref="container" class="rs-visual vp-raw rs-bay rs-live-proof">
    <p v-if="hasFailed">The live panel could not start in this browser.</p>
  </div>
</template>
