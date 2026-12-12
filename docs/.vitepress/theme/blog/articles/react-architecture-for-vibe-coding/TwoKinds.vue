<script setup lang="ts">
/**
 * "Server state and app state, side by side": the catalog's request (the server's data, under the
 * label `Catalog`) and the cart's first write (the app's own, under `Cart`) on two lanes, and the
 * total, which reads both and stores neither. Everything is in place from the first frame.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { CATALOG_EVENTS, FIRST_ADD, SCREEN_AFTER_FIRST, SCREEN_BEFORE_CLICKS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const LANE = { x: 128, end: 400 };
const CATALOG_Y = 56;
const CART_Y = 168;
const statuses = CATALOG_EVENTS.map((event) => event.action?.status ?? '');
const [cartWrite] = FIRST_ADD;
const cartLines = JSON.stringify(((cartWrite?.changes?.[0]?.after ?? {}) as { lines?: unknown }).lines ?? []);
const TOTAL = { x: 456, y: 88, width: 184, height: 48 };
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="tk-lanes" viewBox="0 0 640 250" role="img" :aria-label="data.alt">
      <text class="tk-kind" x="0" :y="CATALOG_Y - 6">SERVER STATE</text>
      <text class="tk-label" x="0" :y="CATALOG_Y + 12">Catalog</text>
      <text class="tk-kind" x="0" :y="CART_Y - 6">APP STATE</text>
      <text class="tk-label" x="0" :y="CART_Y + 12">Cart</text>
      <line class="tk-axis" :x1="LANE.x" :x2="LANE.end" :y1="CATALOG_Y" :y2="CATALOG_Y" />
      <line class="tk-axis" :x1="LANE.x" :x2="LANE.end" :y1="CART_Y" :y2="CART_Y" />

      <g v-for="(status, index) in statuses" :key="status" class="tk-event" :class="{ 'is-lit': step === 0, 'is-done': step > 0 }">
        <circle :cx="LANE.x + 50 + index * 120" :cy="CATALOG_Y" r="7" />
        <text :x="LANE.x + 50 + index * 120" :y="CATALOG_Y + 24" text-anchor="middle">{{ status }}</text>
      </g>
      <g class="tk-event" :class="{ 'is-lit': step === 1, 'is-done': step > 1, 'is-waiting': step < 1 }">
        <circle :cx="LANE.x + 170" :cy="CART_Y" r="7" />
        <text :x="LANE.x + 170" :y="CART_Y + 24" text-anchor="middle">{{ cartWrite?.origin }}</text>
        <text class="tk-lines" :x="LANE.x + 170" :y="CART_Y + 42" text-anchor="middle">lines: {{ cartLines }}</text>
      </g>

      <VisualWire :d="`M${LANE.end} ${CATALOG_Y} C${LANE.end + 30} ${CATALOG_Y} ${TOTAL.x - 30} ${TOTAL.y + 24} ${TOTAL.x} ${TOTAL.y + 24}`" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <VisualWire :d="`M${LANE.end} ${CART_Y} C${LANE.end + 30} ${CART_Y} ${TOTAL.x - 30} ${TOTAL.y + 24} ${TOTAL.x} ${TOTAL.y + 24}`" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" :delay="200" />
      <VisualNode :x="TOTAL.x" :y="TOTAL.y" :width="TOTAL.width" :height="TOTAL.height" label="computed: reads both" value="Cart total" :state="step === 2 ? 'flash' : 'idle'" :beat="step" />

      <g class="tk-screen">
        <rect :x="TOTAL.x" y="170" :width="TOTAL.width" height="48" rx="10" />
        <text class="tk-kind" :x="TOTAL.x + 14" y="188">THE SCREEN</text>
        <text class="tk-total" :class="{ 'is-shown': step === 0 }" :x="TOTAL.x + 14" y="208">Total: {{ SCREEN_BEFORE_CLICKS.total }}</text>
        <text class="tk-total is-new" :class="{ 'is-shown': step > 0 }" :x="TOTAL.x + 14" y="208">Total: {{ SCREEN_AFTER_FIRST.total }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.rv-stage svg .tk-kind {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  fill: var(--rs-text-faint);
}

.rv-stage svg .tk-label {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
  fill: var(--rs-text);
}

.tk-axis {
  stroke: var(--rs-border-strong);
  stroke-width: 1.2;
}

.tk-event circle {
  fill: var(--rs-paper);
  stroke: var(--rs-text-muted);
  stroke-width: 1.6;
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.tk-event.is-lit circle {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.tk-event.is-done circle {
  fill: var(--rs-text-muted);
}

.tk-event.is-waiting {
  opacity: 0.25;
}

.tk-event {
  transition: opacity 0.4s ease;
}

.rv-stage svg .tk-event text {
  font-size: 11.5px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .tk-event .tk-lines {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.tk-screen rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.tk-total {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.tk-total.is-shown {
  opacity: 1;
}

.rv-stage svg .tk-total {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .tk-total.is-new {
  fill: var(--rs-orange);
}
</style>
