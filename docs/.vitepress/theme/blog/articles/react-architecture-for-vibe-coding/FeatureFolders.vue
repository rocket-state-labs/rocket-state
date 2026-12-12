<script setup lang="ts">
/**
 * "Who may read and who may write": the slice's four feature folders and the screen that wires
 * them. Inside the cart, a private pod (the lock) and the read-only view everyone else gets (the
 * eye). A click reaches the cart only through its action; the checkout reads the cart's view and
 * the catalog, and catalog and cart never meet. A drawing of the slice's files, not of a capture.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const BOX = { y: 128, width: 148, height: 118 };
const FEATURES = [
  { name: 'catalog/', x: 0, lines: ['catalog$', 'ProductList'] },
  { name: 'cart/', x: 164, lines: ['cartState$', 'cart$ view', 'addToCart()'] },
  { name: 'checkout/', x: 328, lines: ['cartTotalInCents$', 'CartTotal'] },
  { name: 'session/', x: 492, lines: ['session$'] },
];
const lineY = (index: number) => BOX.y + 52 + index * 22;
const CART = FEATURES[1];
const CHECKOUT = FEATURES[2];
const CATALOG = FEATURES[0];

const SHOP = { x: 232, y: 10, width: 176, height: 46 };
const clickPath = `M${SHOP.x + SHOP.width / 2 - 20} ${SHOP.y + SHOP.height} C${SHOP.x + SHOP.width / 2 - 20} 96 ${CART.x + 120} 96 ${CART.x + 120} ${lineY(2) - 14}`;
const listPath = `M${SHOP.x + 30} ${SHOP.y + SHOP.height} C${SHOP.x + 30} 92 ${CATALOG.x + 74} 92 ${CATALOG.x + 74} ${BOX.y}`;
const readsCart = `M${CHECKOUT.x} ${lineY(1) - 4} L${CART.x + BOX.width} ${lineY(1) - 4}`;
const readsCatalog = `M${CHECKOUT.x + 74} ${BOX.y + BOX.height} C${CHECKOUT.x + 74} 292 ${CATALOG.x + 74} 292 ${CATALOG.x + 74} ${BOX.y + BOX.height}`;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="ff-map" viewBox="0 0 640 300" role="img" :aria-label="data.alt">
      <g class="ff-link" :class="{ 'is-shown': step === 2 }">
        <VisualWire :d="listPath" state="idle" />
        <VisualWire :d="clickPath" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      </g>
      <g class="ff-link ff-reads" :class="{ 'is-shown': step === 3 }">
        <VisualWire :d="readsCart" :state="step === 3 ? 'lit' : 'idle'" :pulse="step === 3" :beat="step" />
        <VisualWire :d="readsCatalog" :state="step === 3 ? 'lit' : 'idle'" :pulse="step === 3" :beat="step" :delay="200" />
        <text class="ff-note" :x="(CATALOG.x + CHECKOUT.x) / 2 + 74" y="296" text-anchor="middle">reads, never writes</text>
      </g>
      <VisualNode :x="SHOP.x" :y="SHOP.y" :width="SHOP.width" :height="SHOP.height" label="holds no state" value="screens/Shop" :state="step === 2 ? 'lit' : 'idle'" :beat="step" />

      <g v-for="feature in FEATURES" :key="feature.name" class="ff-folder" :class="{ 'is-lit': (step === 1 && feature === CART) || (step === 3 && feature === CHECKOUT) }">
        <rect :x="feature.x" :y="BOX.y" :width="BOX.width" :height="BOX.height" rx="12" />
        <text class="ff-name" :x="feature.x + 14" :y="BOX.y + 26">{{ feature.name }}</text>
        <text v-for="(line, index) in feature.lines" :key="line" class="ff-line" :x="feature.x + (feature === CART && index < 2 ? 34 : 14)" :y="lineY(index)">{{ line }}</text>
      </g>

      <g class="ff-mark" :class="{ 'is-lit': step === 1 }">
        <g :transform="`translate(${CART.x + 20} ${lineY(0) - 5})`">
          <path d="M-4 -1v-3a4 4 0 0 1 8 0v3" />
          <rect x="-6" y="-1" width="12" height="9" rx="2" />
        </g>
        <g :transform="`translate(${CART.x + 20} ${lineY(1) - 4})`">
          <path d="M-7 0q7 -7 14 0q-7 7 -14 0z" />
          <circle r="2.4" />
        </g>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.ff-folder rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.ff-folder.is-lit rect {
  stroke: var(--rs-orange);
  stroke-width: 1.6;
}

.rv-stage svg .ff-name {
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .ff-line {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.ff-link {
  opacity: 0.2;
  transition: opacity 0.45s ease;
}

.ff-link.is-shown {
  opacity: 1;
}

.ff-reads :deep(.rv-wire-line) {
  stroke-dasharray: 4 5;
}

.rv-stage svg .ff-note {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.ff-mark path,
.ff-mark rect,
.ff-mark circle {
  fill: none;
  stroke: var(--rs-text-muted);
  stroke-width: 1.4;
  transition: stroke 0.4s ease;
}

.ff-mark circle {
  fill: var(--rs-text-muted);
  stroke: none;
}

.ff-mark.is-lit path,
.ff-mark.is-lit rect {
  stroke: var(--rs-orange);
}

.ff-mark.is-lit circle {
  fill: var(--rs-orange);
}
</style>
