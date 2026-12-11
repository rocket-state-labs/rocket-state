<script setup lang="ts">
/**
 * A list of events as a tool returned them, one `<HubRow>` each, in the session's panel, under
 * the call that returned them: for an order of actions, or a page of events, at a glance.
 *
 *     <HubRows tool="wait_for_event" call="settleMs: 300"><HubRow ... /></HubRows>
 */
import { ref } from 'vue';
import { useHubReveal } from './useHubReveal';

const props = defineProps<{ tool: string; call?: string; caption?: string }>();

const root = ref<HTMLElement>();
const { isRevealed, wasSeenBefore } = useHubReveal(`rows-${props.tool}-${props.call ?? ''}`, root);
</script>

<template>
  <figure
    ref="root"
    class="rs-visual vp-raw rs-hub-rows rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-hub-rows-panel rs-rise">
      <header>
        <span class="rs-hub-rows-server"><i />rocket-state</span>
        <b>{{ tool }}</b>
        <span v-if="call">{{ call }}</span>
      </header>
      <ol><slot /></ol>
    </div>
    <figcaption v-if="caption">{{ caption }}</figcaption>
  </figure>
</template>

<style scoped>
/* (Not a framed picture: the page's figures have a frame and a shadow, this one draws its own) */
.rs-hub-rows.rs-visual {
  box-shadow: none;
}

.rs-hub-rows {
  margin: 28px 0;
  border: 0;
  background: transparent;
  overflow: visible;
}

.rs-hub-rows-panel {
  padding: 0 12px 12px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 14px;
  background: var(--rs-panel);
  box-shadow: 0 14px 30px -16px rgba(22, 24, 28, 0.35);
}

.rs-hub-rows-panel header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  margin: 0 -12px 12px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--rs-panel-border);
  font-family: var(--rs-font-mono);
  font-size: 12px;
  color: var(--rs-panel-label);
}

.rs-hub-rows-panel header b {
  font-weight: 500;
  color: var(--rs-panel-accent);
}

.rs-hub-rows-server {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 999px;
  font-size: 10.5px;
  color: var(--rs-panel-bright);
}

.rs-hub-rows-server i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-orange);
}

.rs-hub-rows-panel ol {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0;
  padding: 0;
}

.rs-hub-rows figcaption {
  margin-top: 12px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--rs-text-faint);
}
</style>
