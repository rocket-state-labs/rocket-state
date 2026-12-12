<script setup lang="ts">
/**
 * A library's own logo beside its name, for a table or a sentence. Rocket State draws its mark,
 * and React's atom is drawn here too: it is a few strokes, and no race table needs a file of it.
 *
 * The libraries of the race tables have their logos in `LOGOS`; the libraries only an adapter
 * serves have theirs here. Every file in `docs/public/libraries/` is the project's own logo,
 * from its own repository or site: XState's logomark from Stately's `statelyai/public-assets`
 * (`logos/svg-optimised-for-web/xstate-logomark-black-nobg.svg`, its padding trimmed for a
 * line of text), drawn white in the dark as Stately's white logomark is; TanStack Query's
 * emblem from `TanStack/query` (`media/emblem-light.svg`, rounded to two decimals).
 */
import { withBase } from 'vitepress';
import { computed } from 'vue';
import { LOGOS } from '../landing/bench/benchTables';
import RocketMark from '../landing/RocketMark.vue';
import { LOGO_SIZES } from './logoSizes';

const ADAPTER_LOGOS: Record<string, string> = {
  xstate: '/libraries/xstate.svg',
  tanstackQuery: '/libraries/tanstack-query.svg',
};

const props = defineProps<{ id: string }>();

const source = computed(() => LOGOS[props.id] ?? ADAPTER_LOGOS[props.id]);
const size = computed(() => LOGO_SIZES[source.value ?? '']);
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
    <img
      v-else-if="source"
      :class="{ 'is-ink': id === 'xstate' }"
      :src="withBase(source)"
      :width="size?.[0]"
      :height="size?.[1]"
      alt=""
      loading="lazy"
      decoding="async"
    />
  </span>
</template>

<style>
/* XState's logomark is black ink: on a dark page it is the white one Stately publishes beside it */
.dark .rs-library-logo.is-xstate img.is-ink {
  filter: invert(1);
}
</style>
