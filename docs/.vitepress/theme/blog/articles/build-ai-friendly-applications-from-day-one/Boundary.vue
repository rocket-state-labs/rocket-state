<script setup lang="ts">
/**
 * "Where the data stays": in development the app reports to the server on the reader's machine
 * through a gate that keeps values under secret key names in the app; a production build has no
 * sender at all. The values are the capture's sign-in, and the counts the capture's two bundles.
 */
import { computed } from 'vue';
import { DEFAULT_MCP_HOST } from '../../../../../../src/mcp/wire.ts';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { BUNDLES, FACTS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const NODE = { width: 132, height: 46 };
const DEV_Y = 34;
const PROD_Y = 196;
const [development, production] = BUNDLES;
const counts = (bundle: (typeof BUNDLES)[number] | undefined) =>
  `/events ${bundle?.events ?? 0} · ${DEFAULT_MCP_HOST} ${bundle?.address ?? 0} · redact ${bundle?.redact ?? 0}`;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="bd-boundary" viewBox="0 0 640 262" role="img" :aria-label="data.alt">
      <text class="bd-scene" x="0" y="16">DEVELOPMENT</text>
      <g class="bd-dev" :class="{ 'is-dim': step === 2 }">
        <VisualWire :d="`M${NODE.width} ${DEV_Y + 23} L216 ${DEV_Y + 23}`" :state="step === 0 ? 'lit' : 'idle'" :pulse="step === 0" :beat="step" />
        <VisualWire :d="`M${216 + 96} ${DEV_Y + 23} L${360} ${DEV_Y + 23}`" :state="step === 0 ? 'lit' : 'idle'" :pulse="step === 0" :beat="step" :delay="250" />
        <VisualWire :d="`M${360 + NODE.width} ${DEV_Y + 23} L${640 - 120} ${DEV_Y + 23}`" state="idle" />
        <VisualNode :x="0" :y="DEV_Y" :width="NODE.width" :height="NODE.height" label="your app" value="Account" :state="step === 0 ? 'lit' : 'idle'" :beat="step" />
        <g class="bd-gate" :class="{ 'is-lit': step === 1 }">
          <rect x="216" :y="DEV_Y - 4" width="96" height="54" rx="10" />
          <text class="bd-gate-label" x="264" :y="DEV_Y + 18" text-anchor="middle">REDACTION</text>
          <text class="bd-gate-label" x="264" :y="DEV_Y + 34" text-anchor="middle">by key name</text>
        </g>
        <VisualNode :x="360" :y="DEV_Y" :width="NODE.width" :height="NODE.height" :label="DEFAULT_MCP_HOST" value="rocket-state mcp" state="idle" />
        <VisualNode :x="520" :y="DEV_Y" :width="120" :height="NODE.height" label="reads" value="your agent" state="idle" />
      </g>

      <g class="bd-packets" :class="{ 'is-shown': step === 1, 'is-dim': step === 2 }">
        <text class="bd-key" x="0" y="116">accessToken</text>
        <text class="bd-out bd-kept" x="216" y="116">{{ FACTS.token }}</text>
        <text class="bd-note" x="460" y="116">kept in the app</text>
        <text class="bd-key" x="0" y="140">email</text>
        <text class="bd-out" x="216" y="140">"{{ FACTS.email }}"</text>
        <text class="bd-note" x="460" y="140">not on the default list</text>
      </g>

      <line class="bd-rule" x1="0" x2="640" y1="166" y2="166" />
      <text class="bd-scene" x="0" y="186">PRODUCTION BUILD</text>
      <g class="bd-prod" :class="{ 'is-lit': step === 2 }">
        <VisualNode :x="0" :y="PROD_Y" :width="NODE.width" :height="NODE.height" label="your app" value="Account" :state="step === 2 ? 'lit' : 'idle'" :beat="step" />
        <text class="bd-none" :x="NODE.width + 24" :y="PROD_Y + 20">the sender is not in this build</text>
        <text class="bd-counts" :x="NODE.width + 24" :y="PROD_Y + 38">{{ counts(production) }}</text>
      </g>
      <text class="bd-counts bd-dev-counts" :class="{ 'is-shown': step === 2 }" :x="NODE.width + 24" :y="PROD_Y + 56">development bundle: {{ counts(development) }}</text>
    </svg>
  </StepFrame>
</template>

<style scoped>
.rv-stage svg .bd-scene {
  font-size: 10px;
  letter-spacing: 0.09em;
  fill: var(--rs-text-faint);
}

.bd-dev,
.bd-packets,
.bd-prod,
.bd-dev-counts {
  transition: opacity 0.45s ease;
}

.bd-dev.is-dim,
.bd-packets.is-dim {
  opacity: 0.35;
}

.bd-packets {
  opacity: 0.2;
}

.bd-packets.is-shown {
  opacity: 1;
}

.bd-prod {
  opacity: 0.45;
}

.bd-prod.is-lit {
  opacity: 1;
}

.bd-dev-counts {
  opacity: 0;
}

.bd-dev-counts.is-shown {
  opacity: 1;
}

.bd-gate rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.bd-gate.is-lit rect {
  stroke: var(--rs-orange);
  stroke-width: 1.6;
}

.rv-stage svg .bd-gate-label {
  font-size: 9.5px;
  letter-spacing: 0.06em;
  fill: var(--rs-text-muted);
}

.rv-stage svg .bd-key {
  font-size: 12px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .bd-out {
  font-size: 12px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .bd-out.bd-kept {
  fill: var(--rs-orange);
}

.rv-stage svg .bd-note {
  font-size: 11px;
  fill: var(--rs-text-faint);
}

.bd-rule {
  stroke: var(--rs-border);
  stroke-dasharray: 3 5;
}

.rv-stage svg .bd-none {
  font-size: 12.5px;
  fill: var(--rs-text);
}

.rv-stage svg .bd-counts {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}
</style>
