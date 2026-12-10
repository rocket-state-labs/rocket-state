<script setup lang="ts">
/** A library's own logo beside its name, for a table or a sentence. Rocket State draws its mark. */
import { withBase } from 'vitepress';
import { LOGOS } from '../landing/bench/benchTables';
import RocketMark from '../landing/RocketMark.vue';

defineProps<{ id: string }>();
</script>

<template>
  <span class="rs-library-logo" :class="`is-${id}`" aria-hidden="true">
    <RocketMark v-if="id === 'rocket'" :plays-launch="false" />
    <img v-else-if="LOGOS[id]" :src="withBase(LOGOS[id])" alt="" loading="lazy" decoding="async" />
  </span>
</template>
