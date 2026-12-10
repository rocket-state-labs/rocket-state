<script setup lang="ts">
/**
 * A grid of cards, for a handful of parallel points that each deserve a name, a
 * sentence and a way onward: `<Cards><Card title="..." href="...">...</Card></Cards>`.
 * It reads faster than a table whose second column is prose.
 */
withDefaults(defineProps<{ columns?: 2 | 3 }>(), { columns: 2 });
</script>

<template>
  <div class="rs-cards" :class="`has-${columns}`"><slot /></div>
</template>
