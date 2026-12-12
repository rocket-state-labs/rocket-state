<script setup lang="ts">
/**
 * One toggle, eight setups: the same small tree eight times (the shell, the header, the list, the
 * badge, twenty rows), lit where a component ran after todo 3 was toggled, from the capture, with
 * the count under each. The trees that ran the fewest are underlined.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { StepCount } from './story.ts';
import type { TreesData } from './visuals.ts';

const props = defineProps<{ data: TreesData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const CELL = { width: 154, height: 150, gapX: 8, gapY: 12 };
const xOf = (index: number) => (index % 4) * (CELL.width + CELL.gapX);
const yOf = (index: number) => Math.floor(index / 4) * (CELL.height + CELL.gapY);
const CHILDREN: Array<[keyof StepCount['counts'], string]> = [
  ['Header', 'H'],
  ['TodoList', 'L'],
  ['ThemeBadge', 'B'],
];
const ROWS = Array.from({ length: 20 }, (_, index) => index + 1);

/** Which rows ran: all of them, or the toggled one, or none. Leaves count as their row. */
function rowRan(row: StepCount, id: number): boolean {
  const ran = row.counts['Row fn runs'] + row.counts['Checkbox leaf'] + row.counts['Title leaf'];
  if (ran >= 20) return true;
  return ran > 0 && id === 3;
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 316" role="img" :aria-label="data.alt" class="rr-trees">
      <g v-for="(row, index) in data.toggled" :key="row.setup" :transform="`translate(${xOf(index)} ${yOf(index)})`">
        <rect class="rr-cell" :class="{ 'is-fewest': step === 2 && row.total === data.fewest }" x="0" y="0" :width="CELL.width" :height="CELL.height" rx="10" />
        <text class="rr-setup" x="10" y="18">{{ row.setup }}</text>
        <circle class="rr-dot" :class="{ 'is-ran': step >= 1 && row.counts.App > 0 }" cx="77" cy="34" r="6" />
        <g v-for="([key, letter], childIndex) in CHILDREN" :key="key">
          <line class="rr-edge" x1="77" y1="40" :x2="37 + childIndex * 40" y2="54" />
          <circle class="rr-dot" :class="{ 'is-ran': step >= 1 && row.counts[key] > 0 }" :cx="37 + childIndex * 40" cy="60" r="8" />
          <text class="rr-letter" :x="37 + childIndex * 40" y="63.5" text-anchor="middle">{{ letter }}</text>
        </g>
        <circle
          v-for="id in ROWS"
          :key="id"
          class="rr-dot is-row"
          :class="{ 'is-ran': step >= 1 && rowRan(row, id) }"
          :cx="14 + ((id - 1) % 10) * 14"
          :cy="86 + Math.floor((id - 1) / 10) * 14"
          r="4.5"
        />
        <text class="rr-count rv-fade" :class="{ 'is-hidden': step < 1 }" x="10" y="138">{{ row.total }}</text>
        <text class="rr-ran rv-fade" :class="{ 'is-hidden': step < 1 }" x="38" y="138">ran</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.rr-cell {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
  transition: stroke 0.4s ease;
}

.rr-cell.is-fewest {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.rv-stage svg .rr-setup {
  font-size: 10px;
  fill: var(--rs-text-muted);
}

.rr-edge {
  stroke: var(--rs-border-strong);
}

.rr-dot {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.rr-dot.is-ran {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.rv-stage svg .rr-letter {
  font-size: 8px;
  fill: var(--rs-text-faint);
  pointer-events: none;
}

.rv-stage svg .rr-count {
  font-family: var(--rs-font-display);
  font-size: 20px;
  font-weight: 600;
}

.rv-stage svg .rr-ran {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .rr-cell,
  .rr-dot {
    transition: none;
  }
}
</style>
