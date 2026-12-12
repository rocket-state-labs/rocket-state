<script setup lang="ts">
/**
 * Where MobX, Jotai and Valtio draw the line around what they announce, as three panels of the
 * same wishlist (`items`, `count`, `seen`). MobX: one line around the observables, drawn by the
 * action. Jotai: a line around each atom. Valtio: one line around the whole proxy, with `seen`
 * inside it but sealed. Then a write to `items` lights what each line holds; `seen` stays out.
 * Conceptual.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { LIBRARIES } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const PANEL = 204;
const GAP = 14;
const BOX = { width: 124, height: 30 };
const FIELDS = ['items', 'count', 'seen'];
/** Each field's top, in a panel: `seen` set apart, below the other two. */
const fieldY = (index: number) => [70, 112, 172][index];

interface Ring {
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string;
  isDim?: boolean;
}

/** The lines each library draws, around the fields it announces. */
function ringsOf(id: string, left: number): Ring[] {
  const boxX = left + (PANEL - BOX.width) / 2;
  if (id === 'mobx') return [{ x: boxX - 14, y: fieldY(0) - 24, width: BOX.width + 28, height: fieldY(1) + BOX.height - fieldY(0) + 36, label: 'action' }];
  if (id === 'jotai')
    return FIELDS.map((_, index) => ({ x: boxX - 7, y: fieldY(index) - 7, width: BOX.width + 14, height: BOX.height + 14, isDim: index === 2 }));
  return [{ x: boxX - 18, y: fieldY(0) - 28, width: BOX.width + 36, height: fieldY(2) + BOX.height - fieldY(0) + 46, label: 'proxy' }];
}

const panels = LIBRARIES.map((library, index) => {
  const left = 4 + index * (PANEL + GAP);
  return { library, left, boxX: left + (PANEL - BOX.width) / 2, rings: ringsOf(library.id, left) };
});

/** Whether a field lights when `items` is written: the fields inside the line. */
function lights(id: string, field: string): boolean {
  if (field === 'seen') return false;
  return id !== 'jotai' || field === 'items' || field === 'count';
}

/** The word under `seen`: why its change is not announced. */
const SEEN_NOTE: Record<string, string> = { mobx: 'not observable', jotai: 'changed in place', valtio: 'a Set, sealed' };
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 250" role="img" :aria-label="data.alt" class="tl-drawing">
      <g v-for="panel in panels" :key="panel.library.id">
        <rect class="tl-panel" :x="panel.left" y="0" :width="PANEL" height="246" rx="12" />
        <text class="tl-name" :x="panel.left + 16" y="26">{{ panel.library.name }}</text>
        <text class="rv-quiet" :x="panel.left + PANEL - 16" y="26" text-anchor="end">{{ panel.library.unit }}</text>

        <g class="tl-rings" :class="{ 'is-shown': step >= 1 }">
          <g v-for="(ring, index) in panel.rings" :key="index" :style="{ '--tl-order': index }" class="tl-ring" :class="{ 'is-dim': ring.isDim, 'is-hit': step === 2 && !ring.isDim }">
            <rect :x="ring.x" :y="ring.y" :width="ring.width" :height="ring.height" rx="10" />
            <text v-if="ring.label" :x="ring.x + 10" :y="ring.y + 14">{{ ring.label }}</text>
          </g>
        </g>

        <g
          v-for="(field, index) in FIELDS"
          :key="field"
          class="tl-field"
          :class="{
            'is-lit': step === 2 && lights(panel.library.id, field),
            'is-sealed': field === 'seen' && panel.library.id === 'valtio',
            'is-outside': field === 'seen',
          }"
        >
          <rect :x="panel.boxX" :y="fieldY(index)" :width="BOX.width" :height="BOX.height" rx="7" />
          <text :x="panel.boxX + BOX.width / 2" :y="fieldY(index) + 19" text-anchor="middle">{{ field }}</text>
        </g>
        <text class="tl-seen-note" :class="{ 'is-shown': step >= 1 }" :x="panel.left + PANEL / 2" y="234" text-anchor="middle">
          {{ SEEN_NOTE[panel.library.id] }}{{ step === 2 ? ': no event' : '' }}
        </text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.tl-panel {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
}

.rv-stage svg .tl-name {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
}

.tl-field rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.rv-stage svg .tl-field text {
  font-size: 12px;
}

.tl-field.is-lit rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rv-stage svg .tl-field.is-lit text {
  fill: var(--rs-orange-deep);
  font-weight: 600;
}

.tl-field.is-outside rect {
  stroke-dasharray: 3 3;
}

.tl-field.is-sealed rect {
  fill: var(--rs-border);
  stroke: var(--rs-text-ghost);
}

.rv-stage svg .tl-field.is-sealed text {
  fill: var(--rs-text-faint);
}

.tl-ring {
  opacity: 0;
  transition: opacity 0.45s ease;
  transition-delay: calc(var(--tl-order) * 140ms);
}

.tl-rings.is-shown .tl-ring {
  opacity: 1;
}

.tl-rings.is-shown .tl-ring.is-dim {
  opacity: 0.45;
}

.tl-ring rect {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-width: 1.3;
  stroke-dasharray: 5 4;
  transition: stroke 0.4s ease;
}

.tl-ring.is-hit rect {
  stroke: var(--rs-orange);
}

.rv-stage svg .tl-ring text {
  font-size: 9.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .tl-seen-note {
  font-size: 10px;
  fill: var(--rs-text-faint);
  opacity: 0;
  transition: opacity 0.4s ease 0.3s;
}

.rv-stage svg .tl-seen-note.is-shown {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .tl-field rect,
  .tl-ring,
  .tl-ring rect,
  .rv-stage svg .tl-seen-note {
    transition: none;
  }
}
</style>
