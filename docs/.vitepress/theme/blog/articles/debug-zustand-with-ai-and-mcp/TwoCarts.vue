<script setup lang="ts">
/**
 * One cart, two stores: the store made when the module loads, which the Add button writes to and
 * the header's count reads, and the store the provider makes, which the drawer reads. One click,
 * then what each part of the screen shows. The screen's values are the capture's; a step only
 * lights, shows or dims what is already in place.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { CLICK, SCREEN_TWO } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const added = (CLICK.find((event) => event.type === 'zustand/Cart')?.changes ?? []).map((change) => change.after);

const STORE_A = { x: 20, y: 150, width: 250, height: 52 };
const STORE_B = { x: 370, y: 150, width: 250, height: 52 };
const ADD = { x: 0, y: 40, width: 130 };
const COUNT = { x: 150, y: 40, width: 130 };
const DRAWER = { x: 430, y: 40, width: 130 };

const down = (from: { x: number; width: number }, to: { x: number; width: number }, fromY: number, toY: number) =>
  `M${from.x + from.width / 2} ${fromY} C${from.x + from.width / 2} ${(fromY + toY) / 2} ${to.x + to.width / 2} ${(fromY + toY) / 2} ${to.x + to.width / 2} ${toY}`;
const addToStore = down(ADD, { x: STORE_A.x - 30, width: STORE_A.width }, ADD.y + 46, STORE_A.y);
const storeToCount = down({ x: STORE_A.x + 30, width: STORE_A.width }, COUNT, STORE_A.y, COUNT.y + 46);
const storeToDrawer = down(STORE_B, DRAWER, STORE_B.y, DRAWER.y + 46);
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="zd-carts" viewBox="0 0 640 262" role="img" :aria-label="data.alt">
      <text class="rv-quiet" x="0" y="14">The page</text>
      <text class="rv-quiet" x="0" y="140">Its stores</text>

      <VisualWire :d="addToStore" :state="step === 0 ? 'lit' : 'idle'" :pulse="step === 0" :beat="step" />
      <VisualWire :d="storeToCount" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
      <VisualWire :d="storeToDrawer" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />

      <VisualNode :x="ADD.x" :y="ADD.y" :width="ADD.width" label="button" value="Add" :state="step === 0 ? 'lit' : 'idle'" />
      <VisualNode :x="COUNT.x" :y="COUNT.y" :width="COUNT.width" label="header count" :value="SCREEN_TWO.badge" :state="step === 1 ? 'lit' : 'idle'" />
      <VisualNode :x="DRAWER.x" :y="DRAWER.y" :width="DRAWER.width" label="drawer" :value="SCREEN_TWO.drawer" :state="step === 2 || step === 3 ? 'lit' : 'idle'" />

      <VisualNode
        :x="STORE_A.x"
        :y="STORE_A.y"
        :width="STORE_A.width"
        :height="STORE_A.height"
        label="Cart · made when the module loads"
        value="useCart"
        :state="step === 0 ? 'flash' : 'idle'"
        :beat="step"
      />
      <VisualNode
        :x="STORE_B.x"
        :y="STORE_B.y"
        :width="STORE_B.width"
        :height="STORE_B.height"
        label="Cart · made by the provider"
        value="createCartStore()"
        :state="step === 3 ? 'lit' : step === 0 ? 'dim' : 'idle'"
      />

      <!-- What each store holds -->
      <text :x="STORE_A.x + 12" :y="STORE_A.y + 76" class="zd-items is-full">items: {{ JSON.stringify(added) }}</text>
      <text :x="STORE_B.x + 12" :y="STORE_B.y + 76" class="zd-items" :class="{ 'is-lit': step >= 2 }">items: []</text>
      <text :x="STORE_B.x + 12" :y="STORE_B.y + 96" class="zd-note" :class="{ 'is-shown': step === 3 }">a second Cart, never written to</text>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rv-stage svg .zd-items {
  font-size: 11.5px;
  fill: var(--rs-text-muted);
  transition:
    opacity 0.4s ease,
    fill 0.3s ease;
}

.rv-stage svg .zd-items.is-full {
  fill: var(--rs-orange-deep);
}

.rv-stage svg .zd-items.is-lit {
  fill: var(--rs-orange-deep);
}

.rv-stage svg .zd-note {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-orange-deep);
  opacity: 0;
  transition: opacity 0.4s ease;
}

.rv-stage svg .zd-note.is-shown {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .zd-items,
  .zd-note {
    transition: none;
  }
}
</style>
