<script setup lang="ts">
/** The cache's lanes for the typo, the lagging read and the fix, stacked (`CacheLanes.vue`). */
import type { DrawingData } from '../../visuals/types.ts';
import CacheLanes from './CacheLanes.vue';

defineProps<{ data: DrawingData }>();
</script>

<template>
  <CacheLanes :data="data" mode="outcomes" />
</template>
