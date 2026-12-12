<script setup lang="ts">
/**
 * One write, two routes: the same five components under a Zustand store with one selector each,
 * and under pods. The write reaches every selector of the store, and only the reader of the field
 * in pods; in both, the one component whose value changed renders. The counters are the
 * capture's: components rendered, and computing selectors (or functions) that ran.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import { COMPONENTS, type ComponentName } from './story.ts';
import type { OneWriteData } from './visuals.ts';

const props = defineProps<{ data: OneWriteData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** The components whose selector computes a value: they run on every write in Zustand. */
const COMPUTING: ComponentName[] = ['CartBadge', 'Total'];
const LANES = [
  { x: 0, title: 'Zustand, one selector each', source: 'useCart', sourceLabel: 'store' },
  { x: 340, title: 'Pods', source: 'cart$.user.name', sourceLabel: 'pod' },
];
const TILE = { width: 300, height: 30, top: 116, gap: 8 };
const yOf = (index: number) => TILE.top + index * (TILE.height + TILE.gap);

function rendered(lane: number): ComponentName[] {
  return lane === 0 ? props.data.zustand.ran : props.data.pods.ran;
}

/** Whether the write reaches a component's subscription: every one in the store, the reader in pods. */
function isReached(lane: number, name: ComponentName): boolean {
  return lane === 0 || rendered(1).includes(name);
}

function wireState(step: number, lane: number, name: ComponentName): 'idle' | 'lit' | 'dim' {
  if (step === 0) return 'idle';
  return isReached(lane, name) ? 'lit' : 'dim';
}

function tileClass(step: number, lane: number, name: ComponentName): Record<string, boolean> {
  const isRendered = step >= 2 && rendered(lane).includes(name);
  const selectorRan = step >= 1 && lane === 0 && COMPUTING.includes(name);
  return { 'is-rendered': isRendered, 'is-checked': selectorRan && !isRendered, 'is-quiet': step >= 1 && !isReached(lane, name) };
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 372" role="img" :aria-label="data.alt" class="zs-one">
      <line class="rv-rule" x1="320" y1="0" x2="320" y2="368" />
      <g v-for="(lane, laneIndex) in LANES" :key="lane.title">
        <text class="rv-quiet" :x="lane.x" y="12">{{ lane.title }}</text>
        <g class="zs-source" :class="{ 'is-lit': step >= 1 }">
          <rect :x="lane.x" y="28" :width="TILE.width" height="44" rx="10" />
          <text class="zs-source-label" :x="lane.x + 12" y="45">{{ lane.sourceLabel }}</text>
          <text class="zs-source-name" :x="lane.x + 12" y="63">{{ lane.source }}</text>
          <text class="zs-write rv-fade" :class="{ 'is-hidden': step < 1 }" :x="lane.x + TILE.width - 12" y="63" text-anchor="end">{{ data.write }}</text>
        </g>
        <VisualWire
          v-for="(name, index) in COMPONENTS"
          :key="`wire-${name}`"
          :d="`M${lane.x + 22} 72 L${lane.x + 22} ${yOf(index) + TILE.height / 2} L${lane.x + 34} ${yOf(index) + TILE.height / 2}`"
          :state="wireState(step, laneIndex, name)"
          :pulse="step === 1 && isReached(laneIndex, name)"
          :beat="step"
          :delay="index * 70"
        />
        <g v-for="(name, index) in COMPONENTS" :key="name" class="zs-tile" :class="tileClass(step, laneIndex, name)">
          <rect :x="lane.x + 34" :y="yOf(index)" :width="TILE.width - 34" :height="TILE.height" rx="7" />
          <text class="zs-tile-name" :x="lane.x + 46" :y="yOf(index) + 19">{{ name }}</text>
          <text v-if="laneIndex === 0 && COMPUTING.includes(name)" class="zs-tile-note rv-fade" :class="{ 'is-hidden': step < 1 }" :x="lane.x + TILE.width - 10" :y="yOf(index) + 19" text-anchor="end">ran, same answer</text>
          <text class="zs-tile-note is-render rv-fade" :class="{ 'is-hidden': !(step >= 2 && rendered(laneIndex).includes(name)) }" :x="lane.x + TILE.width - 10" :y="yOf(index) + 19" text-anchor="end">rendered</text>
        </g>
        <g class="zs-tally rv-fade" :class="{ 'is-hidden': step < 2 }">
          <text class="zs-tally-number" :x="lane.x" y="340">{{ rendered(laneIndex).length }}</text>
          <text class="zs-tally-word" :x="lane.x + 22" y="340">rendered</text>
          <text class="zs-tally-number" :x="lane.x + 120" y="340">{{ laneIndex === 0 ? data.zustand.computeCalls : data.pods.computeCalls }}</text>
          <text class="zs-tally-word" :x="lane.x + 142" y="340">{{ laneIndex === 0 ? 'computing selectors ran' : 'computing functions ran' }}</text>
        </g>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.zs-source rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.zs-source.is-lit rect {
  stroke: var(--rs-orange);
}

.rv-stage svg .zs-source-label {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .zs-source-name {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
}

.rv-stage svg .zs-write {
  font-size: 10.5px;
  fill: var(--rs-orange-deep);
}

.zs-tile {
  transition: opacity 0.4s ease;
}

.zs-tile rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.zs-tile.is-checked rect {
  stroke: var(--rs-border-strong);
  stroke-dasharray: 4 3;
}

.zs-tile.is-rendered rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.zs-tile.is-quiet {
  opacity: 0.4;
}

.rv-stage svg .zs-tile-name {
  font-size: 12px;
}

.rv-stage svg .zs-tile-note {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .zs-tile-note.is-render {
  fill: var(--rs-orange-deep);
}

.rv-stage svg .zs-tally-number {
  font-family: var(--rs-font-display);
  font-size: 22px;
  font-weight: 600;
}

.rv-stage svg .zs-tally-word {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

@media (prefers-reduced-motion: reduce) {
  .zs-tile,
  .zs-tile rect,
  .zs-source rect {
    transition: none;
  }
}
</style>
