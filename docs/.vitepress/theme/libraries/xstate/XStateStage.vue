<script setup lang="ts">
/**
 * XState's live stage: the checkout machine drawn above the shared live stage, which runs the
 * real machine with the real `xstateInspector()` in a worker of its own. The drawing listens to
 * the same worker as the stage, and is made from the events the session holds (what an agent
 * reads), not from the actor.
 *
 * The shared stage draws its own frame; inside this one, the two read as one picture.
 */
import { reactive } from 'vue';
import HubLiveStage from '../../hub/HubLiveStage.vue';
import type { StageMessage } from '../../hub/stage/stageProtocol';
import XStateMachineChart from './XStateMachineChart.vue';
import { createEmptyReading, createMachineReading } from './machineReading';

const LABEL = 'Checkout';
const MACHINE_ID = 'checkout';

const { reading, receive } = createMachineReading(LABEL, MACHINE_ID, reactive(createEmptyReading()));

/** Starts the stage's worker, and hands the drawing every message it posts too. */
function createWorker(): Worker {
  const worker = new Worker(new URL('./xstateStage.worker.ts', import.meta.url), {
    type: 'module',
    name: 'XState live stage',
  });
  worker.addEventListener('message', (event: MessageEvent<StageMessage>) => receive(event.data));
  return worker;
}
</script>

<template>
  <div class="rs-visual vp-raw rs-bay xs-stage">
    <XStateMachineChart :reading="reading" :label="LABEL" :machine-id="MACHINE_ID" />
    <HubLiveStage library="xstate" store-kind="an XState actor" :label="LABEL" :create-worker="createWorker" />
  </div>
</template>

<style scoped>
.xs-stage {
  margin: 28px 0;
}

/* The shared stage sits in this frame: its own frame is this one */
.xs-stage :deep(.rs-hub-stage.rs-bay) {
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}
</style>
