<script setup lang="ts">
/** One card of a `<Cards>` grid. With `href` the whole card is the link. */
import { withBase } from 'vitepress';

defineProps<{ title: string; href?: string; tag?: string }>();
</script>

<template>
  <component :is="href ? 'a' : 'div'" class="rs-card" :href="href ? withBase(href) : undefined">
    <span v-if="tag" class="rs-card-tag">{{ tag }}</span>
    <strong class="rs-card-title">
      {{ title }}
      <svg v-if="href" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
    </strong>
    <span class="rs-card-text"><slot /></span>
  </component>
</template>
