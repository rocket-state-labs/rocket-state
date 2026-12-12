<script setup lang="ts">
/** The cache's lanes for the run with the mistyped key, alone (`CacheLanes.vue`). */
import type { DrawingData } from '../../visuals/types.ts';
import CacheLanes from './CacheLanes.vue';

defineProps<{ data: DrawingData }>();
</script>

<template>
  <CacheLanes :data="data" mode="typo" />
</template>
