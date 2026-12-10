<script setup lang="ts">
/**
 * The mark of the assistant in the console. Both are our own drawings, made to be
 * recognised and not to be copies: a burst of uneven rays for Claude, six blades
 * turning inside a hexagon for ChatGPT.
 */
import type { AssistantId } from './scenarios';

defineProps<{ assistant: AssistantId }>();

/** Angle in degrees and length of each ray of the burst: uneven on purpose. */
const BURST_RAYS: Array<[angle: number, length: number]> = [
  [-90, 10.6],
  [-58, 8.4],
  [-27, 10.2],
  [6, 9.2],
  [38, 10.8],
  [70, 8.6],
  [100, 10.4],
  [133, 9],
  [165, 10.7],
  [198, 8.8],
  [230, 10.3],
  [261, 9.4],
];

const BURST_HUB = 2.2;

function toPoint(angleInDegrees: number, radius: number): { x: number; y: number } {
  const angle = (angleInDegrees * Math.PI) / 180;
  return {
    x: Math.round(radius * Math.cos(angle) * 100) / 100,
    y: Math.round(radius * Math.sin(angle) * 100) / 100,
  };
}

const burstPath = BURST_RAYS.map(([angle, length]) => {
  const from = toPoint(angle, BURST_HUB);
  const to = toPoint(angle, length);
  return `M${from.x} ${from.y}L${to.x} ${to.y}`;
}).join('');

const KNOT_OUTER_RADIUS = 10.4;
const KNOT_INNER_RADIUS = 4.5;
/** How far past the inner hexagon each blade runs before it meets the outline. */
const KNOT_BLADE_REACH = 1.42;

const knotOutline =
  Array.from({ length: 6 }, (unused, corner) => {
    const point = toPoint(corner * 60 - 90, KNOT_OUTER_RADIUS);
    return `${corner === 0 ? 'M' : 'L'}${point.x} ${point.y}`;
  }).join('') + 'Z';

// Each side of the inner hexagon, carried on in one direction: the six blades of the knot
const knotBlades = Array.from({ length: 6 }, (unused, corner) => {
  const from = toPoint(corner * 60, KNOT_INNER_RADIUS);
  const through = toPoint(corner * 60 + 60, KNOT_INNER_RADIUS);
  const end = {
    x: Math.round((from.x + (through.x - from.x) * (1 + KNOT_BLADE_REACH)) * 100) / 100,
    y: Math.round((from.y + (through.y - from.y) * (1 + KNOT_BLADE_REACH)) * 100) / 100,
  };
  return `M${from.x} ${from.y}L${end.x} ${end.y}`;
}).join('');
</script>

<template>
  <svg class="rs-assistant-mark" viewBox="-12 -12 24 24" aria-hidden="true" focusable="false">
    <path v-if="assistant === 'claude'" class="is-burst" :d="burstPath" />
    <g v-else class="is-knot">
      <path :d="knotOutline" />
      <path :d="knotBlades" />
    </g>
  </svg>
</template>

<style>
.rs-assistant-mark {
  display: block;
  flex: none;
  width: 18px;
  height: 18px;
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-assistant-mark .is-burst {
  stroke: #d97757;
  stroke-width: 2.7;
}

.rs-assistant-mark .is-knot {
  stroke: currentColor;
  stroke-width: 1.9;
}
</style>
