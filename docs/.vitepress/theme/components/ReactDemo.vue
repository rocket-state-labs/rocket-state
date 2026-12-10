<script setup lang="ts">
/**
 * Mounts one of the live React demos inside a docs page. React is loaded in the
 * browser only, after the page is interactive, so the docs stay fast and the
 * server-rendered HTML contains a plain placeholder.
 *
 * The demos import `rocket-state` through an alias to this repository's source,
 * so what the reader plays with is the library itself, not a mock of it.
 */
import { onBeforeUnmount, onMounted, ref } from 'vue';

const props = defineProps<{ name: string; minHeight?: number }>();

const container = ref<HTMLElement>();
const hasFailed = ref(false);
let unmountDemo: (() => void) | undefined;

onMounted(async () => {
  try {
    const { mountDemo } = await import('../demos/mount');
    if (container.value !== undefined) {
      unmountDemo = mountDemo(props.name, container.value);
    }
  } catch (error) {
    hasFailed.value = true;
    console.error(error);
  }
});

onBeforeUnmount(() => unmountDemo?.());
</script>

<template>
  <div class="rs-demo" :style="{ minHeight: `${minHeight ?? 320}px` }">
    <div ref="container" class="rs-demo-root" />
    <p v-if="hasFailed" class="rs-demo-fallback">The live demo could not start in this browser.</p>
  </div>
</template>
