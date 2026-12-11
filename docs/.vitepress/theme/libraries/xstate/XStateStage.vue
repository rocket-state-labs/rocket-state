<script setup lang="ts">
/**
 * XState's live stage: the shared live stage, which runs the real machine with the real
 * `xstateInspector()` in a worker of its own, bundled as a developer runs it, with the checkout
 * machine drawn at the top of its frame (the stage's `drawing` slot). The drawing is made from
 * the stage's own messages (`@message`), so from the events the session holds (what an agent
 * reads), not from the actor.
 */
import { reactive } from 'vue';
import HubLiveStage from '../../hub/HubLiveStage.vue';
import XStateMachineChart from './XStateMachineChart.vue';
import { createEmptyReading, createMachineReading } from './machineReading';

const LABEL = 'Checkout';
const MACHINE_ID = 'checkout';

const { reading, receive } = createMachineReading(LABEL, MACHINE_ID, reactive(createEmptyReading()));

const loadWorkerModule = () => import('./xstateStage.worker.ts?stage');
</script>

<template>
  <HubLiveStage
    library="xstate"
    store-kind="an XState actor"
    :label="LABEL"
    :worker-module="loadWorkerModule"
    @message="receive"
  >
    <template #drawing>
      <XStateMachineChart :reading="reading" :label="LABEL" :machine-id="MACHINE_ID" />
    </template>
  </HubLiveStage>
</template>
