<script setup lang="ts">
/**
 * What a write does to an object already held: the state as a small tree, a pin on the value read
 * before the write. Above, Legend-State: the write changes the name inside the tree the pin holds.
 * Under it, Rocket State: the write builds a new root and a new user beside the old ones and shares
 * the settings, and the pin keeps the old tree. The names and flags are the capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { HeldData } from './visuals.ts';

const props = defineProps<{ data: HeldData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** The name the write set, as Legend-State's held object shows it, and the one Rocket State's still has. */
const WRITTEN = computed(() => props.data.legend.beforeName);
const ORIGINAL = computed(() => props.data.rocket.beforeName);
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 300" role="img" :aria-label="data.alt" class="lg-held">
      <!-- Legend-State: one tree, changed in place -->
      <g class="lg-lane" :class="{ 'is-quiet': step === 2 }">
        <text class="rv-quiet" x="0" y="12">{{ data.legend.library }}</text>
        <g class="lg-pin" :class="{ 'is-lit': step >= 1 }">
          <circle cx="22" cy="48" r="6" />
          <text x="34" y="52">before</text>
        </g>
        <path class="lg-edge" d="M150 48 C175 48 175 32 200 32" />
        <path class="lg-edge" d="M150 48 C175 48 175 82 200 82" />
        <rect class="lg-node" x="80" y="34" width="70" height="28" rx="7" />
        <text class="lg-key" x="94" y="52">state</text>
        <rect class="lg-node" :class="{ 'is-changed': step >= 1 }" x="200" y="18" width="150" height="28" rx="7" />
        <text class="lg-key" x="212" y="36">user.name</text>
        <text class="lg-value" :class="{ 'is-changed': step >= 1 }" x="338" y="36" text-anchor="end">{{ step >= 1 ? WRITTEN : ORIGINAL }}</text>
        <rect class="lg-node" x="200" y="68" width="150" height="28" rx="7" />
        <text class="lg-key" x="212" y="86">settings.theme</text>
        <text class="lg-value" x="338" y="86" text-anchor="end">dark</text>
        <text class="rv-note rv-fade" :class="{ 'is-hidden': step < 1 }" x="372" y="36">the held tree changed</text>
        <text class="lg-flag rv-fade" :class="{ 'is-hidden': step < 1 }" x="372" y="62">after === before: {{ data.legend.isSameRoot }}</text>
      </g>

      <line class="rv-rule" x1="0" x2="640" y1="128" y2="128" />

      <!-- Rocket State: a new root and user, the settings shared -->
      <g class="lg-lane" :class="{ 'is-quiet': step === 1 }">
        <text class="rv-quiet" x="0" y="154">{{ data.rocket.library }}</text>
        <g class="lg-pin" :class="{ 'is-lit': step >= 2 }">
          <circle cx="22" cy="204" r="6" />
          <text x="34" y="208">before</text>
        </g>
        <path class="lg-edge" d="M150 204 C175 204 175 188 200 188" />
        <path class="lg-edge" d="M150 204 C175 204 175 238 200 238" />
        <rect class="lg-node" x="80" y="190" width="70" height="28" rx="7" />
        <text class="lg-key" x="94" y="208">state</text>
        <rect class="lg-node" x="200" y="174" width="150" height="28" rx="7" />
        <text class="lg-key" x="212" y="192">user.name</text>
        <text class="lg-value" x="338" y="192" text-anchor="end">{{ ORIGINAL }}</text>
        <rect class="lg-node is-shared" :class="{ 'is-lit': step >= 2 }" x="200" y="224" width="150" height="28" rx="7" />
        <text class="lg-key" x="212" y="242">settings.theme</text>
        <text class="lg-value" x="338" y="242" text-anchor="end">dark</text>

        <g class="rv-fade" :class="{ 'is-hidden': step < 2 }">
          <path class="lg-edge is-new" d="M560 246 C530 246 520 222 510 202" />
          <path class="lg-edge is-new" d="M560 246 C470 246 440 238 350 238" />
          <rect class="lg-node is-new" x="400" y="174" width="150" height="28" rx="7" />
          <text class="lg-key" x="412" y="192">user.name</text>
          <text class="lg-value is-changed" x="538" y="192" text-anchor="end">{{ WRITTEN }}</text>
          <rect class="lg-node is-new" x="560" y="232" width="70" height="28" rx="7" />
          <text class="lg-key" x="572" y="250">state</text>
          <text class="rv-note" x="400" y="164">a new root and a new user</text>
          <text class="lg-flag" x="200" y="280">settings shared: after.settings === before.settings is {{ data.rocket.isSameSettings }}</text>
        </g>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.lg-lane {
  transition: opacity 0.4s ease;
}

.lg-lane.is-quiet {
  opacity: 0.35;
}

.lg-node {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.lg-node.is-changed,
.lg-node.is-new {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.lg-node.is-shared.is-lit {
  stroke: var(--rs-green);
  stroke-width: 1.5;
}

.lg-edge {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-width: 1.3;
}

.lg-edge.is-new {
  stroke: var(--rs-orange);
}

.rv-stage svg .lg-key {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .lg-value {
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
}

.rv-stage svg .lg-value.is-changed {
  fill: var(--rs-orange-deep);
}

.rv-stage svg .lg-flag {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.lg-pin circle {
  fill: var(--rs-still);
  transition: fill 0.4s ease;
}

.lg-pin.is-lit circle {
  fill: var(--rs-orange);
}

.rv-stage svg .lg-pin text {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .lg-lane,
  .lg-node,
  .lg-pin circle {
    transition: none;
  }
}
</style>
