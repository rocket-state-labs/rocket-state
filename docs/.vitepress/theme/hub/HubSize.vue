<script setup lang="ts">
/**
 * The most an entry point may weigh, gzipped, for a sentence: `<HubSize entry="rocket-state/adapters/redux" />`
 * gives "1.5 kB". Read from `.size-limit.json`, the limit `pnpm size` fails the build over.
 */
import { sizeLimitOf } from './libraryFacts';

const props = defineProps<{ entry: string }>();
const limit = sizeLimitOf(props.entry);
</script>

<template>
  <span class="rs-hub-size">{{ limit }}</span>
</template>
