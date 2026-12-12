<script setup lang="ts">
/**
 * The same actions, read two ways. Left, a person's list: every action after the cursor as a row,
 * the heartbeats grey and the cart's actions orange, named at the side. Right, a program's call:
 * `except: { action: "heartbeat" }`, and what is left once the heartbeats fall away. The rows are
 * the capture's `list_events`, in order.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { BUG_WAIT, isHeartbeat, LISTS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const ROW = 7;
const TOP = 46;
const rows = LISTS.all.map((event, index) => ({ y: TOP + index * ROW, isHeartbeat: isHeartbeat(event), name: event.action?.type ?? event.type }));
const HEIGHT = TOP + rows.length * ROW + 16;

/** The cart's rows, each with its name placed at the side, pushed down so no two names touch. */
const named = rows
  .filter((row) => !row.isHeartbeat)
  .reduce<Array<{ y: number; labelY: number; name: string }>>((placed, row) => {
    const previous = placed[placed.length - 1];
    const labelY = Math.max(row.y + 5, previous === undefined ? 0 : previous.labelY + 14);
    return [...placed, { y: row.y, labelY, name: row.name }];
  }, []);

const call = JSON.stringify(BUG_WAIT.args.except).replace(/[{]/g, '{ ').replace(/[}]/g, ' }').replace(/:/g, ': ');
const cardY = (index: number) => 104 + index * 40;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg :viewBox="`0 0 640 ${HEIGHT}`" role="img" :aria-label="data.alt" class="tr-drawing">
      <text class="rv-quiet" x="4" y="22">A person reads a list</text>
      <g class="tr-list" :class="{ 'is-sorted': step >= 1 }">
        <rect
          v-for="(row, index) in rows"
          :key="index"
          class="tr-row"
          :class="{ 'is-beat': row.isHeartbeat, 'is-cart': !row.isHeartbeat }"
          x="4"
          :y="row.y"
          width="130"
          height="5"
          rx="2"
        />
        <g v-for="label in named" :key="label.y" class="tr-name">
          <path :d="`M138 ${label.y + 2.5} L150 ${label.labelY - 3.5} L156 ${label.labelY - 3.5}`" />
          <text x="160" :y="label.labelY">{{ label.name }}</text>
        </g>
        <text class="tr-count" x="4" :y="HEIGHT - 2">{{ rows.length }} rows to scroll</text>
      </g>

      <line class="tr-divider" x1="330" x2="330" y1="10" :y2="HEIGHT - 6" />

      <text class="rv-quiet" x="350" y="22">A program asks</text>
      <g class="tr-call" :class="{ 'is-shown': step >= 2 }">
        <rect x="350" y="40" width="286" height="40" rx="9" />
        <text x="364" y="58" class="tr-call-tool">wait_for_event</text>
        <text x="364" y="73" class="tr-call-args">except: {{ call }}</text>
      </g>
      <g class="tr-strip">
        <rect
          v-for="(row, index) in rows"
          :key="index"
          class="tr-row"
          :class="{ 'is-beat': row.isHeartbeat, 'is-cart': !row.isHeartbeat, 'is-gone': step >= 2 && row.isHeartbeat }"
          x="350"
          :y="row.y"
          width="10"
          height="5"
          rx="2"
        />
      </g>
      <g v-for="(label, index) in named" :key="`card-${label.y}`" class="tr-card" :class="{ 'is-shown': step >= 2 }" :style="{ '--tr-order': index }">
        <rect x="380" :y="cardY(index)" width="256" height="30" rx="8" />
        <text x="394" :y="cardY(index) + 19">{{ label.name }}</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.tr-row {
  fill: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    opacity 0.45s ease;
}

.is-sorted .tr-row.is-beat,
.tr-strip .tr-row.is-beat {
  fill: var(--rs-border);
}

.is-sorted .tr-row.is-cart,
.tr-strip .tr-row.is-cart {
  fill: var(--rs-orange);
}

.tr-row.is-gone {
  opacity: 0.12;
}

.tr-name {
  opacity: 0;
  transition: opacity 0.4s ease 0.2s;
}

.is-sorted .tr-name {
  opacity: 1;
}

.tr-name path {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1;
}

.rv-stage svg .tr-name text {
  font-size: 10.5px;
  fill: var(--rs-orange-deep);
}

.rv-stage svg .tr-count {
  font-size: 9.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.tr-divider {
  stroke: var(--rs-border);
}

.tr-call,
.tr-card {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.tr-card {
  transition-delay: calc(var(--tr-order) * 140ms + 300ms);
}

.tr-call.is-shown,
.tr-card.is-shown {
  opacity: 1;
}

.tr-call rect {
  fill: var(--rs-panel);
  stroke: var(--rs-panel-border);
}

.rv-stage svg .tr-call-tool {
  font-size: 11px;
  font-weight: 600;
  fill: var(--rs-panel-bright);
}

.rv-stage svg .tr-call-args {
  font-size: 10.5px;
  fill: var(--rs-panel-accent);
}

.tr-card rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rv-stage svg .tr-card text {
  font-size: 11.5px;
  fill: var(--rs-text);
}

@media (prefers-reduced-motion: reduce) {
  .tr-row,
  .tr-name,
  .tr-call,
  .tr-card {
    transition: none;
  }
}
</style>
