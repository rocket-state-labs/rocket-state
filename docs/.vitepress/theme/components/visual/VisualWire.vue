<script setup lang="ts">
/**
 * A line between two pieces of a drawing. `d` is drawn in the direction things
 * travel along it. While `pulse` is set, a signal runs down it once: the wire is
 * drawn in orange and a dot travels its length, as the wires of the home page's
 * stage do. `beat` restarts that (give it the step).
 */
withDefaults(
  defineProps<{
    d: string;
    state?: 'idle' | 'lit' | 'dim';
    pulse?: boolean;
    beat?: number;
    /** A pulse that sets off later than the others of its step, in milliseconds. */
    delay?: number;
  }>(),
  { state: 'idle', pulse: false, beat: 0, delay: 0 },
);
</script>

<template>
  <g class="rv-wire" :class="`is-${state}`">
    <path class="rv-wire-line" :d="d" />
    <g v-if="pulse" :key="beat" :style="{ '--rv-delay': `${delay}ms` }">
      <path class="rv-wire-signal" :d="d" pathLength="1" />
      <circle class="rv-wire-dot" r="3.6" :style="{ offsetPath: `path('${d}')` }" />
    </g>
  </g>
</template>
