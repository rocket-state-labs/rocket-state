<script setup lang="ts">
/**
 * Which tool reads which layer, as a sketch: an agent at the left, one running React app at the
 * right as four stacked layers (the page, its components, its stores, its errors), and a line from
 * the agent to each layer through the tools that read it. Every part is in place from the first
 * frame; a step lights one layer and its line.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const LAYERS = [
  { name: 'Page and DOM', tools: 'Playwright MCP · Chrome DevTools MCP' },
  { name: 'Components', tools: 'React DevTools for agents, via Chrome DevTools MCP' },
  { name: 'Stores', tools: 'Reactotron MCP · Rocket State MCP' },
  { name: 'Errors and logs', tools: 'Sentry MCP · Next.js DevTools MCP' },
];
const WINDOW = { x: 236, y: 8, width: 402, height: 276 };
const LAYER_TOP = WINDOW.y + 40;
const LAYER_HEIGHT = 50;
const LAYER_GAP = 8;
const layerY = (index: number) => LAYER_TOP + index * (LAYER_HEIGHT + LAYER_GAP);
const AGENT = { x: 0, y: 124, width: 120, height: 52 };
const from = { x: AGENT.x + AGENT.width, y: AGENT.y + AGENT.height / 2 };

function lineOf(index: number): string {
  const toY = layerY(index) + LAYER_HEIGHT / 2;
  const toX = WINDOW.x + 12;
  const bend = (from.x + toX) / 2;
  return `M${from.x} ${from.y} C${bend} ${from.y} ${bend} ${toY} ${toX} ${toY}`;
}

function layerClass(step: number, index: number): Record<string, boolean> {
  return { 'is-read': step >= index, 'is-current': step === index };
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="al-layers" viewBox="0 0 640 292" role="img" :aria-label="data.alt">
      <!-- The agent -->
      <rect class="al-agent" :x="AGENT.x" :y="AGENT.y" :width="AGENT.width" :height="AGENT.height" rx="10" />
      <text class="al-small" :x="AGENT.x + 14" :y="AGENT.y + 19">your agent</text>
      <text class="al-name" :x="AGENT.x + 14" :y="AGENT.y + 39">MCP client</text>

      <!-- The app, as a browser window of four layers -->
      <rect class="al-window" :x="WINDOW.x" :y="WINDOW.y" :width="WINDOW.width" :height="WINDOW.height" rx="12" />
      <line class="al-bar" :x1="WINDOW.x" :x2="WINDOW.x + WINDOW.width" :y1="WINDOW.y + 28" :y2="WINDOW.y + 28" />
      <circle v-for="dot in 3" :key="dot" class="al-dot" :cx="WINDOW.x + 4 + dot * 12" :cy="WINDOW.y + 14" r="3.4" />
      <text class="al-small" :x="WINDOW.x + 56" :y="WINDOW.y + 18">one running React app</text>

      <g v-for="(layer, index) in LAYERS" :key="layer.name" class="al-layer" :class="layerClass(step, index)">
        <path class="al-line" :d="lineOf(index)" />
        <circle class="al-end" :cx="WINDOW.x + 12" :cy="layerY(index) + LAYER_HEIGHT / 2" r="3.6" />
        <rect class="al-box" :x="WINDOW.x + 12" :y="layerY(index)" :width="WINDOW.width - 24" :height="LAYER_HEIGHT" rx="8" />
        <text class="al-name" :x="WINDOW.x + 28" :y="layerY(index) + 21">{{ layer.name }}</text>
        <text class="al-tools" :x="WINDOW.x + 28" :y="layerY(index) + 39">{{ layer.tools }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.al-agent,
.al-window {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.al-bar {
  stroke: var(--rs-border);
}

.al-dot {
  fill: var(--rs-border-strong);
}

.al-layers .al-small {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.al-layers .al-name {
  font-family: var(--rs-font-display);
  font-size: 13.5px;
  font-weight: 600;
}

.al-layers .al-tools {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.al-layer {
  opacity: 0.32;
  transition: opacity 0.45s ease;
}

.al-layer.is-read {
  opacity: 1;
}

.al-box {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
  transition:
    fill 0.35s ease,
    stroke 0.35s ease;
}

.al-layer.is-current .al-box {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.al-line {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-width: 1.4;
  transition: stroke 0.35s ease;
}

.al-end {
  fill: var(--rs-border-strong);
  transition: fill 0.35s ease;
}

.al-layer.is-current .al-line {
  stroke: var(--rs-orange);
  stroke-width: 2;
}

.al-layer.is-current .al-end {
  fill: var(--rs-orange);
}
</style>
