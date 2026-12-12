<script setup lang="ts">
/**
 * A figure in a sentence, read from the repository by name: `<Fact name="mcp.port" />`. The names
 * are `facts.ts`'s; an unknown one stops the build, so a page never shows a figure typed by hand
 * or a blank where one should be.
 */
import { computed } from 'vue';
import { readFact } from './facts.ts';

const props = defineProps<{ name: string }>();
const value = computed(() => readFact(props.name));
</script>

<template>
  <span class="rs-fact" :data-fact="name">{{ value }}</span>
</template>
