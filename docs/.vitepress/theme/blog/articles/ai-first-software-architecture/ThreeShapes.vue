<script setup lang="ts">
/**
 * The same app in three shapes, side by side: one store whose writes carry no name, the same
 * store with named writes, and two small stores with one meaning per field. Two features write
 * into each; a red mark sits on the write that breaks the page until the shape removes it.
 * Conceptual, with the real labels of the example's files (`shop-before.mjs`, `shop-named.mjs`,
 * `shop-after.mjs`) and of the actions their events reported.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { NAMED } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** The names the named run's events carried, in the order of the shopper's actions. */
const [SELECTED, , INSPECTED] = NAMED.events.map((event) => event.action?.type ?? '');

const COLUMN = 214;
const columnX = (index: number) => index * COLUMN;
const HEADINGS = ['One store, anonymous writes', 'One store, named writes', 'Small domains'];
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 262" role="img" :aria-label="data.alt" class="architecture-shapes">
      <g v-for="(heading, index) in HEADINGS" :key="heading" class="as-column" :class="{ 'is-on': step === index, 'is-ahead': step < index }">
        <text class="as-heading" :x="columnX(index) + 4" y="16">{{ heading }}</text>
        <text class="as-feature" :x="columnX(index) + 4" y="48">catalog</text>
        <text class="as-feature" :x="columnX(index) + 128" y="48">cart</text>
      </g>

      <!-- 1. One store, anonymous writes -->
      <g class="as-column" :class="{ 'is-on': step === 0 }">
        <rect class="as-store" x="4" y="112" width="190" height="78" rx="9" />
        <text class="as-store-name" x="16" y="134">Shop</text>
        <text class="as-field" x="16" y="156">items</text>
        <text class="as-field is-shared" x="16" y="176">selected</text>
        <VisualWire d="M30 56 C30 90 60 150 74 170" :state="step >= 0 ? 'lit' : 'idle'" />
        <VisualWire d="M150 56 C150 100 110 160 92 172" :state="step >= 0 ? 'lit' : 'idle'" :pulse="step === 0" :beat="step" />
        <circle class="as-fault" cx="128" cy="118" r="6" />
      </g>

      <!-- 2. The same store, each write named -->
      <g class="as-column" :class="{ 'is-on': step === 1, 'is-ahead': step < 1 }">
        <rect class="as-store" :x="columnX(1) + 4" y="112" width="190" height="78" rx="9" />
        <text class="as-store-name" :x="columnX(1) + 16" y="134">Shop</text>
        <text class="as-field" :x="columnX(1) + 16" y="156">items</text>
        <text class="as-field is-shared" :x="columnX(1) + 16" y="176">selected</text>
        <VisualWire :d="`M${columnX(1) + 30} 56 C${columnX(1) + 30} 90 ${columnX(1) + 60} 150 ${columnX(1) + 74} 170`" :state="step >= 1 ? 'lit' : 'idle'" />
        <VisualWire :d="`M${columnX(1) + 150} 56 C${columnX(1) + 150} 100 ${columnX(1) + 110} 160 ${columnX(1) + 92} 172`" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
        <!-- The two names sit between the curves, each against its own: the cart's high, where they are furthest apart -->
        <text class="as-name" :x="columnX(1) + 141" y="70" text-anchor="end">{{ INSPECTED }}</text>
        <text class="as-name" :x="columnX(1) + 44" y="92">{{ SELECTED }}</text>
        <circle class="as-fault" :cx="columnX(1) + 128" cy="118" r="6" />
      </g>

      <!-- 3. Two small stores, one meaning per field -->
      <g class="as-column" :class="{ 'is-on': step === 2, 'is-ahead': step < 2 }">
        <rect class="as-store" :x="columnX(2) + 4" y="112" width="96" height="78" rx="9" />
        <text class="as-store-name" :x="columnX(2) + 14" y="134">Catalog</text>
        <text class="as-field is-own" :x="columnX(2) + 14" y="160">selected</text>
        <text class="as-field is-own" :x="columnX(2) + 14" y="174">ProductId</text>
        <rect class="as-store" :x="columnX(2) + 110" y="112" width="96" height="78" rx="9" />
        <text class="as-store-name" :x="columnX(2) + 120" y="134">Cart</text>
        <text class="as-field" :x="columnX(2) + 120" y="156">items</text>
        <text class="as-field is-own" :x="columnX(2) + 120" y="176">inspectedLine</text>
        <VisualWire :d="`M${columnX(2) + 30} 56 L${columnX(2) + 30} 112`" :state="step >= 2 ? 'lit' : 'idle'" />
        <VisualWire :d="`M${columnX(2) + 150} 56 L${columnX(2) + 150} 112`" :state="step >= 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      </g>

      <!-- The product page reads one field in every shape -->
      <g v-for="index in 3" :key="`page-${index}`" class="as-page" :class="{ 'is-broken': index < 3, 'is-ahead': step < index - 1 }">
        <rect :x="columnX(index - 1) + 4" y="216" :width="index === 3 ? 96 : 190" height="30" rx="7" />
        <text :x="columnX(index - 1) + 14" y="235">product page</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.as-column {
  transition: opacity 0.4s ease;
}

.as-column.is-ahead,
.as-page.is-ahead {
  opacity: 0.25;
}

.rv-stage svg .as-heading {
  font-size: 9.5px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .as-column.is-on .as-heading {
  fill: var(--rs-orange-deep);
}

.rv-stage svg .as-feature {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.as-store {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.rv-stage svg .as-store-name {
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .as-field {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .as-field.is-shared {
  fill: var(--rs-orange-deep);
  font-weight: 600;
}

.rv-stage svg .as-field.is-own {
  fill: var(--rs-text);
}

.rv-stage svg .as-name {
  font-size: 9.5px;
  fill: var(--rs-orange-deep);
}

.as-fault {
  fill: #d0473a;
}

.as-page rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: opacity 0.4s ease;
}

.as-page.is-broken rect {
  stroke: #d0473a;
  stroke-dasharray: 4 3;
}

.rv-stage svg .as-page text {
  font-size: 10px;
  fill: var(--rs-text-muted);
}

@media (prefers-reduced-motion: reduce) {
  .as-column {
    transition: none;
  }
}
</style>
