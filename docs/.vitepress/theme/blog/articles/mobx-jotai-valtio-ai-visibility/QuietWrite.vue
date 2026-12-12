<script setup lang="ts">
/**
 * The write nobody announced: for each library, what the app held in `seen` (printed from inside
 * it) over what the script read (`get_state`), in the same run. After the quiet write the two
 * disagree in all three; after the next add, MobX and Valtio carried the hidden change in with
 * their next event and agree again, while Jotai's `Seen`, an atom nothing wrote, still reads empty.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { LIBRARIES, seenHeldOf, seenReadOf } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const COLUMN = 212;
const shownSet = (values: string[]) => (values.length === 0 ? '{ }' : `{ ${values.join(', ')} }`);

const columns = LIBRARIES.map((library, index) => {
  const held = seenHeldOf(library.run);
  const read = seenReadOf(library);
  // Step 0: after the quiet write; step 1: after the next add
  const states = [0, 1].map((step) => ({
    held: shownSet(held[step]),
    read: shownSet(read[step + 1]),
    agrees: shownSet(held[step]) === shownSet(read[step + 1]),
  }));
  return { library, x: index * COLUMN + 4, states };
});

/** What happened between the app and the script's read, at a step. */
function noteOf(caughtUp: boolean, step: number): string {
  if (step === 0) return 'no event';
  return caughtUp ? 'next event carries it' : 'Seen is its own atom';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 232" role="img" :aria-label="data.alt" class="qw-drawing">
      <g v-for="column in columns" :key="column.library.id" class="qw-column" :class="{ 'is-stuck': step === 1 && !column.states[1].agrees, 'is-caught-up': step === 1 && column.states[1].agrees }">
        <text class="qw-name" :x="column.x + 102" y="18" text-anchor="middle">{{ column.library.name }}</text>

        <text class="rv-quiet" :x="column.x + 14" y="48">the app holds</text>
        <rect class="qw-box is-held" :x="column.x + 8" y="56" width="188" height="40" rx="9" />
        <text :key="`held-${step}`" class="qw-value" :x="column.x + 102" y="81" text-anchor="middle">seen {{ column.states[step].held }}</text>

        <text class="qw-link-note" :x="column.x + 102" y="124" text-anchor="middle">↓ {{ noteOf(column.states[1].agrees, step) }}</text>

        <text class="rv-quiet" :x="column.x + 14" y="150">the script read</text>
        <rect class="qw-box is-read" :x="column.x + 8" y="158" width="188" height="40" rx="9" />
        <text :key="`read-${step}`" class="qw-value is-read" :x="column.x + 102" y="183" text-anchor="middle">seen {{ column.states[step].read }}</text>
        <text class="qw-verdict" :x="column.x + 102" y="220" text-anchor="middle">{{ column.states[step].agrees ? 'agrees with the app' : 'out of date' }}</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rv-stage svg .qw-name {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
}

.qw-box {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.qw-box.is-held {
  fill: var(--rs-paper-tint);
}

.qw-box.is-read {
  stroke: var(--rs-accent);
  stroke-dasharray: 4 3;
}

.rv-stage svg .qw-value {
  font-size: 12.5px;
  font-weight: 600;
  animation: rv-arrive 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rv-stage svg .qw-link-note {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .qw-verdict {
  font-size: 9.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  fill: var(--rs-accent);
}

.qw-column.is-caught-up .qw-box.is-read {
  stroke: var(--rs-green);
  stroke-dasharray: none;
  fill: var(--rs-green-faint);
}

.rv-stage svg .qw-column.is-caught-up .qw-link-note {
  fill: var(--rs-green-deep);
}

.rv-stage svg .qw-column.is-caught-up .qw-verdict {
  fill: var(--rs-green-deep);
}

.qw-column.is-stuck .qw-box.is-read {
  stroke: var(--rs-orange);
  fill: var(--rs-orange-soft);
}

.rv-stage svg .qw-column.is-stuck .qw-verdict,
.rv-stage svg .qw-column.is-stuck .qw-link-note {
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .qw-box {
    transition: none;
  }

  .rv-stage svg .qw-value {
    animation: none;
  }
}
</style>
