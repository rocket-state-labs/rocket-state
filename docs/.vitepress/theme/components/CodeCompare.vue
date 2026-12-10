<script setup lang="ts">
/**
 * Two pieces of code that do the same thing, side by side: another library, then
 * Rocket State. With `stack`, one above the other: for code whose lines are too
 * long to read at half the page's width.
 */
defineProps<{ left: string; right: string; stack?: boolean }>();
</script>

<template>
  <div class="rs-compare" :class="{ 'is-stacked': stack }">
    <div class="rs-compare-side">
      <div class="rs-compare-label">{{ left }}</div>
      <slot name="left" />
    </div>
    <div class="rs-compare-side is-ours">
      <div class="rs-compare-label">{{ right }}</div>
      <slot name="right" />
    </div>
  </div>
</template>
