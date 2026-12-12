<script setup lang="ts">
/**
 * A badge that shows a value worked out from the list (how many lines it has), fed two ways: by a
 * context that holds the list, an open pipe, and by a selector, a gate that compares the badge's
 * answer. One line's quantity changes; the context runs the badge, the selector does not. The
 * counts are the capture's (`lines.tsx`).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { LINES } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const throughContext = LINES[0];
const throughSelector = LINES[3];

const quantityAt = (step: number) => (step === 0 ? throughContext.before : throughContext.after);
const ranText = (count: number) => `LineCount ran ${count}x`;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 236" role="img" :aria-label="data.alt" class="ctx-derived">
      <text class="rv-quiet" x="0" y="14">the cart's lines</text>
      <VisualNode
        :x="0"
        :y="26"
        :width="170"
        label="fuel-cell"
        :value="`× ${quantityAt(step)}`"
        :state="step === 0 ? 'flash' : 'idle'"
        :beat="step"
      />
      <VisualNode :x="0" :y="84" :width="170" label="antenna" value="× 1" />
      <text class="rv-quiet" x="0" y="158">lines: {{ throughContext.lineCount }}, before and after</text>

      <!-- Through a context: an open pipe -->
      <VisualWire d="M176 74 C230 74 230 58 300 58" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
      <rect class="ctx-pipe" :class="{ 'is-on': step >= 1 }" x="300" y="44" width="120" height="28" rx="14" />
      <text class="ctx-pipe-text" x="360" y="62" text-anchor="middle">context</text>
      <VisualWire d="M420 58 L470 58" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" :delay="500" />
      <VisualNode
        :x="470"
        :y="35"
        :width="170"
        label="LineCount badge"
        :value="`${throughContext.lineCount} lines`"
        :state="step === 1 ? 'flash' : step >= 1 ? 'lit' : 'idle'"
        :beat="step"
        :count="step >= 1 ? throughContext.badge : 0"
        :note="step >= 1 ? ranText(throughContext.badge) : undefined"
        note-place="below"
      />

      <!-- Through a selector: a gate that compares the answer -->
      <VisualWire d="M176 74 C230 74 230 170 300 170" :state="step >= 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <g class="ctx-gate" :class="{ 'is-on': step >= 2 }">
        <rect x="300" y="152" width="120" height="36" rx="8" />
        <text x="360" y="168" text-anchor="middle">lines.length</text>
        <text class="ctx-gate-answer" x="360" y="182" text-anchor="middle">
          {{ step >= 2 ? `${throughSelector.lineCount} = ${throughSelector.lineCount}, stop` : 'selector' }}
        </text>
      </g>
      <VisualWire d="M420 170 L470 170" state="dim" />
      <VisualNode
        :x="470"
        :y="147"
        :width="170"
        label="LineCount badge"
        :value="`${throughSelector.lineCount} lines`"
        :count="step >= 2 ? throughSelector.badge : 0"
        :note="step >= 2 ? ranText(throughSelector.badge) : undefined"
        note-place="below"
      />
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.ctx-pipe {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    stroke 0.3s ease,
    fill 0.3s ease;
}

.ctx-pipe.is-on {
  stroke: var(--rs-orange);
  fill: var(--rs-orange-soft);
}

.rv-stage svg .ctx-pipe-text {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.ctx-gate rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  stroke-width: 1.4;
  transition: stroke 0.3s ease;
}

.ctx-gate.is-on rect {
  stroke: var(--rs-text);
}

.rv-stage svg .ctx-gate text {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .ctx-gate .ctx-gate-answer {
  font-size: 9.5px;
  letter-spacing: 0.04em;
  fill: var(--rs-text-faint);
}

.rv-stage svg .ctx-gate.is-on .ctx-gate-answer {
  fill: var(--rs-text);
}

@media (prefers-reduced-motion: reduce) {
  .ctx-pipe,
  .ctx-gate rect {
    transition: none;
  }
}
</style>
