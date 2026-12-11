<script setup lang="ts">
/**
 * What the engine shows from inside, in one write: a button writes to a pod and names
 * itself as the write's origin, the write wakes the satellite that saves the cart, and of the
 * eight components on the screen only the badge that shows the count renders. Under it, the
 * same three facts as an agent reads them: `origin`, `triggeredBy`, and what rendered.
 *
 * It plays on a loop of a few seconds while `isPlaying`, one CSS timeline for every part. A
 * reader who asked for less motion, or a page that has not arrived, gets the write done.
 */
defineProps<{ isPlaying: boolean }>();

interface Tile {
  name: string;
  x: number;
  y: number;
  isRendered?: boolean;
}

const TILE_WIDTH = 120;
const TILE_HEIGHT = 40;

/** The components on the screen: only the badge reads `cart$.items`. */
const TILES: Tile[] = [
  { name: 'Header', x: 10, y: 160 },
  { name: 'CartBadge', x: 140, y: 160, isRendered: true },
  { name: 'ProductList', x: 270, y: 160 },
  { name: 'Filters', x: 400, y: 160 },
  { name: 'Search', x: 10, y: 212 },
  { name: 'Price', x: 140, y: 212 },
  { name: 'Reviews', x: 270, y: 212 },
  { name: 'Footer', x: 400, y: 212 },
];

const TILE_COUNT = TILES.length;
</script>

<template>
  <figure class="rs-engine-diagram" :class="{ 'is-playing': isPlaying }">
    <svg viewBox="0 0 530 262" role="img" aria-labelledby="rs-engine-diagram-text">
      <title id="rs-engine-diagram-text">
        AddButton writes to the pod cart$, as the write's origin. The write wakes the satellite
        SaveCart, and of {{ TILE_COUNT }} components only CartBadge renders.
      </title>

      <!-- The wires, and the light each write sends down them -->
      <path class="e-wire" d="M118 60H172" />
      <path class="e-wire" d="M338 60H424" />
      <path class="e-wire" d="M200 92V156" />
      <path class="e-comet is-origin" d="M118 60H172" pathLength="100" />
      <path class="e-comet is-woke" d="M338 60H424" pathLength="100" />
      <path class="e-comet is-render" d="M200 92V156" pathLength="100" />
      <text class="e-label" x="145" y="48" text-anchor="middle">origin</text>
      <text class="e-label" x="381" y="48" text-anchor="middle">woke</text>
      <text class="e-label" x="208" y="128">renders</text>

      <!-- The component that wrote -->
      <g class="e-button">
        <rect x="10" y="40" width="108" height="40" rx="10" />
        <text x="64" y="65" text-anchor="middle">AddButton</text>
      </g>

      <!-- The pod, its field, and the value the write brought -->
      <g class="e-pod">
        <rect x="176" y="28" width="160" height="64" rx="12" />
        <text class="e-pod-name" x="192" y="53">cart$</text>
        <text class="e-pod-field" x="192" y="76">.items.length</text>
        <text class="e-pod-before" x="318" y="76" text-anchor="end">2</text>
        <text class="e-pod-after" x="318" y="76" text-anchor="end">3</text>
      </g>

      <!-- The satellite it woke -->
      <g class="e-satellite">
        <circle class="e-orbit" cx="452" cy="60" r="27" />
        <circle class="e-core" cx="452" cy="60" r="11" />
        <circle class="e-moon" cx="479" cy="60" r="4" />
        <text x="452" y="114" text-anchor="middle">SaveCart</text>
      </g>

      <!-- The screen: one component renders, the others stay as they were -->
      <g
        v-for="tile in TILES"
        :key="tile.name"
        class="e-tile"
        :class="{ 'is-rendered': tile.isRendered }"
      >
        <rect :x="tile.x" :y="tile.y" :width="TILE_WIDTH" :height="TILE_HEIGHT" rx="9" />
        <text :x="tile.x + 12" :y="tile.y + 25">{{ tile.name }}</text>
        <circle :cx="tile.x + TILE_WIDTH - 14" :cy="tile.y + 20" r="3.5" />
      </g>
    </svg>

    <figcaption class="rs-engine-reads">
      <span class="e-chip is-first"><i>origin</i> "AddButton"</span>
      <span class="e-chip is-second"><i>triggeredBy</i> ["Cart.items"]</span>
      <span class="e-chip is-third"><i>rendered</i> 1 of {{ TILE_COUNT }}</span>
    </figcaption>
  </figure>
</template>

<style scoped>
.rs-engine-diagram {
  --e-loop: 6.4s;
  margin: 0;
}

.rs-engine-diagram svg {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
  font-family: var(--rs-font-mono);
}

/* ------------------------------------------------------------------ the parts */

.e-wire {
  fill: none;
  stroke: rgba(255, 255, 255, 0.22);
  stroke-width: 1.5;
  stroke-dasharray: 2 6;
  stroke-linecap: round;
}

.e-label {
  font-size: 11px;
  letter-spacing: 0.06em;
  fill: var(--rs-panel-label);
}

.e-button rect {
  fill: var(--rs-panel-soft);
  stroke: rgba(255, 255, 255, 0.18);
  stroke-width: 1.2;
}

.e-button text,
.e-tile text,
.e-satellite text {
  font-size: 13px;
  fill: var(--rs-panel-bright);
}

.e-pod rect {
  fill: rgba(246, 130, 31, 0.08);
  stroke: rgba(246, 130, 31, 0.55);
  stroke-width: 1.4;
}

.e-pod-name {
  font-size: 15px;
  font-weight: 600;
  fill: var(--rs-orange-light);
}

.e-pod-field {
  font-size: 12px;
  fill: var(--rs-panel-text);
}

.e-pod-before,
.e-pod-after {
  font-size: 14px;
  font-weight: 600;
  fill: #ffffff;
}

/* The write done, as a still shows it */
.e-pod-before {
  opacity: 0;
}

.e-orbit {
  fill: none;
  stroke: rgba(255, 255, 255, 0.25);
  stroke-width: 1.2;
  stroke-dasharray: 2 5;
}

.e-core {
  fill: var(--rs-panel-soft);
  stroke: var(--rs-orange);
  stroke-width: 1.6;
}

.e-moon {
  fill: var(--rs-orange-light);
}

.e-tile rect {
  fill: rgba(255, 255, 255, 0.03);
  stroke: rgba(255, 255, 255, 0.12);
  stroke-width: 1;
}

.e-tile text {
  font-size: 12px;
  fill: var(--rs-panel-label);
}

.e-tile circle {
  fill: rgba(255, 255, 255, 0.14);
}

.e-tile.is-rendered rect {
  fill: rgba(246, 130, 31, 0.12);
  stroke: var(--rs-orange);
}

.e-tile.is-rendered text {
  fill: #ffffff;
}

.e-tile.is-rendered circle {
  fill: var(--rs-orange);
}

.e-comet {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 3;
  stroke-linecap: round;
  stroke-dasharray: 16 200;
  stroke-dashoffset: -100;
  opacity: 0;
  filter: drop-shadow(0 0 5px rgba(246, 130, 31, 0.8));
}

/* ----------------------------------------------------------------- what it reads */

.rs-engine-reads {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 18px;
}

.e-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 11px;
  border: 1px solid rgba(246, 130, 31, 0.45);
  border-radius: 999px;
  background: rgba(246, 130, 31, 0.1);
  font-family: var(--rs-font-mono);
  font-size: 12px;
  color: var(--rs-panel-bright);
  white-space: nowrap;
}

.e-chip i {
  font-style: normal;
  color: var(--rs-orange-light);
}

/* ------------------------------------------------------------------ the loop */

/*
 * One timeline for every part, a few seconds long: the press (5%), the light to the pod
 * (6-16%), the new value (17%), the lights to the satellite and the badge (18-28%), the
 * satellite and the badge lit (28-55%), the three facts in turn, and the fade back (92%).
 */
.is-playing .e-button rect {
  animation: e-press var(--e-loop) ease infinite;
}

.is-playing .e-comet.is-origin {
  animation: e-travel-origin var(--e-loop) linear infinite;
}

.is-playing .e-comet.is-woke,
.is-playing .e-comet.is-render {
  animation: e-travel-wake var(--e-loop) linear infinite;
}

.is-playing .e-pod rect {
  animation: e-pod var(--e-loop) ease infinite;
}

.is-playing .e-pod-before {
  animation: e-before var(--e-loop) step-end infinite;
}

.is-playing .e-pod-after {
  animation: e-after var(--e-loop) step-end infinite;
}

.is-playing .e-core {
  animation: e-core var(--e-loop) ease infinite;
}

.is-playing .e-moon {
  transform-origin: 452px 60px;
  animation: e-moon var(--e-loop) cubic-bezier(0.3, 0.7, 0.3, 1) infinite;
}

.is-playing .e-tile.is-rendered rect {
  animation: e-render var(--e-loop) ease infinite;
}

.is-playing .e-tile.is-rendered circle {
  animation: e-render-dot var(--e-loop) ease infinite;
}

.is-playing .e-chip.is-first {
  animation: e-chip-first var(--e-loop) ease infinite;
}

.is-playing .e-chip.is-second {
  animation: e-chip-second var(--e-loop) ease infinite;
}

.is-playing .e-chip.is-third {
  animation: e-chip-third var(--e-loop) ease infinite;
}

@keyframes e-press {
  0%,
  3%,
  14%,
  100% {
    fill: var(--rs-panel-soft);
    stroke: rgba(255, 255, 255, 0.18);
  }
  5% {
    fill: rgba(246, 130, 31, 0.22);
    stroke: var(--rs-orange);
  }
}

@keyframes e-travel-origin {
  0%,
  6% {
    stroke-dashoffset: 16;
    opacity: 0;
  }
  7% {
    opacity: 1;
  }
  15% {
    opacity: 1;
  }
  16%,
  100% {
    stroke-dashoffset: -100;
    opacity: 0;
  }
}

@keyframes e-travel-wake {
  0%,
  18% {
    stroke-dashoffset: 16;
    opacity: 0;
  }
  19% {
    opacity: 1;
  }
  27% {
    opacity: 1;
  }
  28%,
  100% {
    stroke-dashoffset: -100;
    opacity: 0;
  }
}

@keyframes e-pod {
  0%,
  15%,
  45%,
  100% {
    fill: rgba(246, 130, 31, 0.08);
    stroke: rgba(246, 130, 31, 0.55);
  }
  18% {
    fill: rgba(246, 130, 31, 0.24);
    stroke: var(--rs-orange-light);
  }
}

@keyframes e-before {
  0% {
    opacity: 1;
  }
  17% {
    opacity: 0;
  }
  96% {
    opacity: 1;
  }
}

@keyframes e-after {
  0% {
    opacity: 0;
  }
  17% {
    opacity: 1;
  }
  96% {
    opacity: 0;
  }
}

@keyframes e-core {
  0%,
  27%,
  60%,
  100% {
    fill: var(--rs-panel-soft);
  }
  32% {
    fill: rgba(246, 130, 31, 0.5);
  }
}

@keyframes e-moon {
  0%,
  28% {
    transform: rotate(0deg);
  }
  60%,
  100% {
    transform: rotate(360deg);
  }
}

@keyframes e-render {
  0%,
  27% {
    fill: rgba(255, 255, 255, 0.03);
    stroke: rgba(255, 255, 255, 0.12);
  }
  30% {
    fill: rgba(246, 130, 31, 0.32);
    stroke: var(--rs-orange-light);
  }
  55%,
  92% {
    fill: rgba(246, 130, 31, 0.12);
    stroke: var(--rs-orange);
  }
  100% {
    fill: rgba(255, 255, 255, 0.03);
    stroke: rgba(255, 255, 255, 0.12);
  }
}

@keyframes e-render-dot {
  0%,
  27%,
  100% {
    fill: rgba(255, 255, 255, 0.14);
  }
  30%,
  92% {
    fill: var(--rs-orange);
  }
}

@keyframes e-chip-first {
  0%,
  15% {
    opacity: 0;
    transform: translateY(5px);
  }
  20%,
  90% {
    opacity: 1;
    transform: none;
  }
  97%,
  100% {
    opacity: 0;
  }
}

@keyframes e-chip-second {
  0%,
  27% {
    opacity: 0;
    transform: translateY(5px);
  }
  32%,
  90% {
    opacity: 1;
    transform: none;
  }
  97%,
  100% {
    opacity: 0;
  }
}

@keyframes e-chip-third {
  0%,
  31% {
    opacity: 0;
    transform: translateY(5px);
  }
  36%,
  90% {
    opacity: 1;
    transform: none;
  }
  97%,
  100% {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .is-playing * {
    animation: none !important;
  }
}
</style>
