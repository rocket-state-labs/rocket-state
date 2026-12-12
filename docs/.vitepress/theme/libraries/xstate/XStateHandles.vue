<script setup lang="ts">
/**
 * Two events that changed nothing, side by side, and what `handles` says of each: the one whose
 * type the state lists was refused by a guard; the one it does not list has no transition there.
 * Both are the stage's machine in `cart`, read from one recorded run of the real server: the
 * events as `list_events` returned them, and `get_state` of `Checkout.handles` after them.
 *
 * It arrives as the home page's sections do: the event, then the list it is looked up in, then
 * the answer. A reader who asked for less motion gets it still.
 */
import { ref } from 'vue';
import { useHubReveal } from '../../hub/useHubReveal';

/** `get_state` of `Checkout.handles`, after both events. */
const HANDLES = ['ADD', 'CLEAR', 'CHECKOUT'];

const CASES = [
  {
    title: 'A guard refused it',
    id: 24550520115010,
    action: '{ type: "CHECKOUT", card: "4242", paymentToken: { __type: "Redacted" } }',
    eventType: 'CHECKOUT',
    verdict: 'Listed: cart has a transition for it, and its guard, hasItems, said no.',
  },
  {
    title: 'No state handles it',
    id: 24550520115011,
    action: '{ type: "CANCEL" }',
    eventType: 'CANCEL',
    verdict: 'Not listed: no active state has a transition for it. Only payment handles it.',
  },
];

const root = ref<HTMLElement>();
const { isRevealed, wasSeenBefore } = useHubReveal('handles', root);
</script>

<template>
  <figure
    ref="root"
    class="rs-visual vp-raw rs-bay xs-handles rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="xs-handles-cases">
      <section
        v-for="(shown, index) in CASES"
        :key="shown.id"
        class="xs-handles-case"
        :class="{ 'is-listed': HANDLES.includes(shown.eventType) }"
        :aria-label="shown.title"
      >
        <h3 class="rs-rise" :style="{ '--rs-rise-order': index * 0.4 }">{{ shown.title }}</h3>

        <div class="xs-handles-event rs-rise" :style="{ '--rs-rise-order': 0.6 + index * 0.4 }">
          <span class="xs-handles-type"><i>#{{ shown.id }}</i> <i>xstate/</i>Checkout</span>
          <span class="xs-handles-field"><i>action</i>{{ shown.action }}</span>
          <span class="xs-handles-field is-quiet"><i>changes</i>none: the state is as it was</span>
        </div>

        <div class="xs-handles-lookup rs-rise" :style="{ '--rs-rise-order': 1.4 + index * 0.4 }">
          <span class="xs-handles-path">Checkout.handles</span>
          <span class="xs-handles-chips">
            <code
              v-for="handled in HANDLES"
              :key="handled"
              class="xs-handles-chip"
              :class="{ 'is-match': handled === shown.eventType }"
            >{{ handled }}</code>
            <code v-if="!HANDLES.includes(shown.eventType)" class="xs-handles-chip is-missing">{{ shown.eventType }}</code>
          </span>
        </div>

        <p class="xs-handles-verdict rs-rise" :style="{ '--rs-rise-order': 2.2 + index * 0.4 }">
          <b>{{ shown.title }}.</b> {{ shown.verdict }}
        </p>
      </section>
    </div>
    <figcaption class="xs-handles-caption rs-rise" style="--rs-rise-order: 3">
      The stage's machine, in <code>cart</code> with an empty cart: two events, as the server returned them.
    </figcaption>
  </figure>
</template>

<style scoped>
.xs-handles-cases {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.xs-handles-case {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 14px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 14px;
  background: var(--rs-panel);
  color: var(--rs-panel-text);
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  line-height: 1.55;
}

.xs-handles-case h3 {
  margin: 0;
  padding: 0;
  border: 0;
  line-height: 24px;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--rs-panel-label);
}

.xs-handles-case.is-listed h3 {
  color: var(--rs-orange-light);
}

.xs-handles-event {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 9px;
  background: var(--rs-panel-soft);
}

.xs-handles-type {
  color: var(--rs-panel-bright);
  font-weight: 500;
}

.xs-handles-type i,
.xs-handles-field i {
  font-style: normal;
  font-weight: 400;
  color: var(--rs-panel-label);
}

.xs-handles-field {
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr);
  gap: 8px;
  overflow-wrap: anywhere;
}

.xs-handles-field.is-quiet {
  color: var(--rs-panel-label);
}

.xs-handles-lookup {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.xs-handles-path {
  color: var(--rs-panel-label);
}

.xs-handles-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.xs-handles-chip {
  padding: 1px 9px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 999px;
  background: var(--rs-panel-soft);
  font-family: var(--rs-font-mono);
  font-size: 11px;
  color: var(--rs-panel-text);
}

.xs-handles-chip.is-match {
  border-color: rgba(246, 130, 31, 0.7);
  background: rgba(246, 130, 31, 0.14);
  color: var(--rs-orange-light);
  box-shadow: 0 0 10px rgba(246, 130, 31, 0.25);
}

.xs-handles-chip.is-missing {
  border-style: dashed;
  background: transparent;
  color: var(--rs-panel-label);
  text-decoration: line-through;
  text-decoration-color: rgba(126, 132, 142, 0.8);
}

.xs-handles-verdict {
  margin: 0;
  padding-top: 10px;
  border-top: 1px dashed var(--rs-panel-border);
  font-family: var(--rs-font-body);
  font-size: 13px;
  line-height: 1.5;
  color: var(--rs-panel-text);
}

.xs-handles-verdict b {
  font-weight: 600;
  color: var(--rs-panel-bright);
}

.xs-handles-caption {
  margin-top: 12px;
  font-size: 12.5px;
  color: var(--rs-text-faint);
}

.xs-handles-caption code {
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
}

@media (max-width: 640px) {
  .xs-handles-cases {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
