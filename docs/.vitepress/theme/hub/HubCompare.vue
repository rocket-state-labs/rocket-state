<script setup lang="ts">
/**
 * An option's before and after: what the agent reads without it, and with it, side by side
 * (one above the other on a narrow page). Each side is a list of `<HubRow>`s in a slot, copied
 * from a real session; the title of each side says what differs.
 *
 *     <HubCompare before="Without it" after="With actionsDenylist: 'api/'">
 *       <template #before><HubRow ... /></template>
 *       <template #after><HubRow ... /></template>
 *     </HubCompare>
 */
import { ref } from 'vue';
import { useHubReveal } from './useHubReveal';

const props = defineProps<{ before: string; after: string; caption?: string }>();

const root = ref<HTMLElement>();
const { isRevealed, wasSeenBefore } = useHubReveal(`compare-${props.after}`, root);
</script>

<template>
  <figure
    ref="root"
    class="rs-visual vp-raw rs-hub-compare rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-hub-compare-sides">
      <section class="rs-hub-compare-side rs-rise">
        <header><i class="is-before" />{{ before }}</header>
        <ol><slot name="before" /></ol>
      </section>
      <span class="rs-hub-compare-arrow rs-rise" style="--rs-rise-order: 1" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6" /></svg>
      </span>
      <section class="rs-hub-compare-side is-after rs-rise" style="--rs-rise-order: 2">
        <header><i class="is-after" />{{ after }}</header>
        <ol><slot name="after" /></ol>
      </section>
    </div>
    <figcaption v-if="caption">{{ caption }}</figcaption>
  </figure>
</template>

<style scoped>
/* (Not a framed picture: the page's figures have a frame and a shadow, this one draws its own) */
.rs-hub-compare.rs-visual {
  box-shadow: none;
}

.rs-hub-compare {
  margin: 28px 0;
  border: 0;
  background: transparent;
  overflow: visible;
}

.rs-hub-compare-sides {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 28px minmax(0, 1fr);
  align-items: stretch;
  gap: 10px;
}

.rs-hub-compare-side {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 14px;
  background: var(--rs-panel);
  box-shadow: 0 14px 30px -16px rgba(22, 24, 28, 0.35);
}

.rs-hub-compare-side header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  color: var(--rs-panel-bright);
  overflow-wrap: anywhere;
}

.rs-hub-compare-side header i {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--rs-panel-label);
}

.rs-hub-compare-side header i.is-after {
  background: var(--rs-orange);
  box-shadow: 0 0 0 3px rgba(246, 130, 31, 0.2);
}

.rs-hub-compare-side ol {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0;
  padding: 0;
}

.rs-hub-compare-side.is-after {
  border-color: rgba(246, 130, 31, 0.4);
}

.rs-hub-compare-arrow {
  align-self: center;
  color: var(--rs-text-ghost);
}

.rs-hub-compare-arrow svg {
  width: 24px;
  height: 24px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-hub-compare figcaption {
  margin-top: 12px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--rs-text-faint);
}

@media (max-width: 720px) {
  .rs-hub-compare-sides {
    grid-template-columns: minmax(0, 1fr);
  }

  .rs-hub-compare-arrow {
    justify-self: center;
    transform: rotate(90deg);
  }
}
</style>
