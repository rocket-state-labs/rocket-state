<script setup lang="ts">
/**
 * A library's own logo beside its name, for a table or a sentence. Rocket State draws its mark,
 * and React's atom is drawn here too: it is a few strokes, and no race table needs a file of it.
 *
 * The libraries of the race tables have their logos in `LOGOS`; the libraries only an adapter
 * serves have theirs here. XState's and TanStack Query's are neutral marks drawn for this site
 * (a state and its transition; a refetch around a query), not those projects' own logos.
 */
import { withBase } from 'vitepress';
import { computed } from 'vue';
import { LOGOS } from '../landing/bench/benchTables';
import RocketMark from '../landing/RocketMark.vue';

const ADAPTER_LOGOS: Record<string, string> = {
  xstate: '/libraries/xstate.svg',
  tanstackQuery: '/libraries/tanstack-query.svg',
};

const props = defineProps<{ id: string }>();

const source = computed(() => LOGOS[props.id] ?? ADAPTER_LOGOS[props.id]);
</script>

<template>
  <span class="rs-library-logo" :class="`is-${id}`" aria-hidden="true">
    <RocketMark v-if="id === 'rocket'" :plays-launch="false" />
    <svg v-else-if="id === 'react'" class="rs-react-atom" viewBox="-11.5 -10.23 23 20.46">
      <circle r="2.05" />
      <g>
        <ellipse rx="11" ry="4.2" />
        <ellipse rx="11" ry="4.2" transform="rotate(60)" />
        <ellipse rx="11" ry="4.2" transform="rotate(120)" />
      </g>
    </svg>
    <img v-else-if="source" :src="withBase(source)" alt="" loading="lazy" decoding="async" />
  </span>
</template>
