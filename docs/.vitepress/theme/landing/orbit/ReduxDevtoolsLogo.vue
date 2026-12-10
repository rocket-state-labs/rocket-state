<script setup lang="ts">
/**
 * The Redux DevTools mark, drawn here: a core, two orbits and a body on each.
 * It is a picture of orbits, in a section about orbits, so its two bodies go
 * round (the inner one faster, as they do) while the section's picture moves.
 */
import { useId } from 'vue';

defineProps<{
  /** The bodies go round only while this is true: while the picture around it is running. */
  isTurning: boolean;
}>();

const gradientId = `rs-redux-devtools-${useId()}`;
</script>

<template>
  <svg class="rs-redux-devtools" :class="{ 'is-turning': isTurning }" viewBox="0 0 32 32" aria-hidden="true">
    <defs>
      <linearGradient :id="gradientId" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#6eec8c" />
        <stop offset="1" stop-color="#45e3cc" />
      </linearGradient>
    </defs>
    <circle cx="16" cy="16" r="3.7" :fill="`url(#${gradientId})`" />
    <circle class="is-ring" cx="16" cy="16" r="8.3" :stroke="`url(#${gradientId})`" />
    <circle class="is-ring" cx="16" cy="16" r="13.4" :stroke="`url(#${gradientId})`" />
    <g class="is-inner"><circle cx="22.2" cy="10.5" r="1.9" fill="#e9502c" /></g>
    <g class="is-outer"><circle cx="9.5" cy="4.3" r="1.9" fill="#f0892b" /></g>
  </svg>
</template>

<style scoped>
.rs-redux-devtools {
  display: block;
  overflow: visible;
}

.is-ring {
  fill: none;
  stroke-width: 1.3;
}

.is-inner,
.is-outer {
  transform-origin: 16px 16px;
  animation: rs-redux-devtools-turn 9s linear infinite paused;
}

.is-outer {
  animation-duration: 16s;
}

.rs-redux-devtools.is-turning .is-inner,
.rs-redux-devtools.is-turning .is-outer {
  animation-play-state: running;
}

@keyframes rs-redux-devtools-turn {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .is-inner,
  .is-outer {
    animation: none;
  }
}
</style>
