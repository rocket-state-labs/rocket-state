<script setup lang="ts">
/**
 * The app the agent drives: a browser window on localhost with a small shop in
 * it, the strip that says who is in control, the agent's pointer, and the app's
 * developer panel docked at the side (underneath, when the window is narrow). It only
 * draws what the scene hands it; `locate()` tells the scene where a button is.
 */
import { computed, ref } from 'vue';
import AssistantMark from './AssistantMark.vue';
import type { AppState, AssistantId, DevtoolsAction, PointerTarget } from './scenarios';

const props = defineProps<{
  assistant: AssistantId;
  assistantName: string;
  app: AppState;
  actions: DevtoolsAction[];
  /** The panel's name: the extension the library sends to, or the reports themselves. */
  panelTitle: string;
  pointer: { x: number; y: number; clickCount: number; isLabelOnLeft: boolean };
}>();

/** The pointer's name tag needs about this much room to its right before it is cut off. */
const NAME_TAG_ROOM = 84;

const PRICE = 40;
const DISCOUNT = 4;

const total = computed(() => {
  if (!props.app.hasCartLine) {
    return 0;
  }
  return props.app.isCouponApplied ? PRICE - DISCOUNT : PRICE;
});

function formatMoney(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

const page = ref<HTMLElement>();

/**
 * Where to point to reach something in the app, in pixels from the top left of the
 * page area, and whether the pointer's name tag has to hang to its left there.
 */
function locate(target: PointerTarget): { x: number; y: number; isLabelOnLeft: boolean } {
  const pageElement = page.value;
  if (pageElement === undefined) {
    return { x: 0, y: 0, isLabelOnLeft: false };
  }
  const pageBox = pageElement.getBoundingClientRect();
  if (target === 'aside') {
    // In the shop's top bar, just past its name: nothing there to cover
    return { x: pageBox.width * 0.42, y: 25, isLabelOnLeft: false };
  }
  const targetElement = pageElement.querySelector<HTMLElement>(`[data-pointer-target="${target}"]`);
  if (targetElement === null) {
    // Nothing to point at: wait in the clear middle of the page, between the product and the cart
    return { x: pageBox.width * 0.42, y: pageBox.height * 0.57, isLabelOnLeft: false };
  }
  const targetBox = targetElement.getBoundingClientRect();
  // Low and to the right of the middle, so the pointer does not cover the words it clicks
  const x = targetBox.left - pageBox.left + targetBox.width * 0.72;
  const y = targetBox.top - pageBox.top + targetBox.height * 0.68;
  return { x, y, isLabelOnLeft: x > pageBox.width - NAME_TAG_ROOM };
}

defineExpose({ locate });
</script>

<template>
  <div class="rs-browser" :data-assistant="assistant">
    <header class="rs-browser-bar">
      <span class="rs-browser-dots" aria-hidden="true"><i /><i /><i /></span>
      <span class="rs-browser-nav" aria-hidden="true">
        <svg viewBox="0 0 12 12"><path d="M7.4 2.6 4 6l3.4 3.4" /></svg>
        <svg viewBox="0 0 12 12"><path d="M4.6 2.6 8 6 4.6 9.4" /></svg>
        <svg viewBox="0 0 12 12"><path d="M9.6 6a3.6 3.6 0 1 1-1.2-2.7M9.7 2.2v2.2H7.5" /></svg>
      </span>
      <span class="rs-browser-address">
        <svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.2" /><path d="M6 5.4v3M6 3.6v.2" /></svg>
        localhost:8080
      </span>
      <span class="rs-browser-tools" aria-hidden="true">
        <svg viewBox="0 0 12 12"><rect x="1.8" y="2.2" width="8.4" height="7.6" rx="1.4" /><path d="M7.2 2.4v7.2" /></svg>
      </span>
    </header>

    <div class="rs-browser-control">
      <Transition name="rs-browser-swap" mode="out-in">
        <span :key="assistant" class="rs-browser-control-who">
          <AssistantMark :assistant="assistant" />
          {{ assistantName }} is controlling this tab
        </span>
      </Transition>
      <span class="rs-browser-control-live"><i />live</span>
    </div>

    <div class="rs-browser-split">
      <div ref="page" class="rs-browser-page">
        <div :key="app.reloadCount" class="rs-shop" :class="{ 'is-reloaded': app.reloadCount > 0 }">
          <div class="rs-shop-bar">
            <span class="rs-shop-brand">
              <svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="3.4" /><ellipse cx="8" cy="8" rx="7" ry="2.6" transform="rotate(-24 8 8)" /></svg>
              Orbit Supply
            </span>
            <span class="rs-shop-cart" :class="`is-${app.badgeStatus}`">
              <svg viewBox="0 0 16 16"><path d="M1.6 2.4h2l1.7 7.4h6.9l1.4-5.2H4.6" /><circle cx="6.2" cy="12.6" r="1" /><circle cx="11.6" cy="12.6" r="1" /></svg>
              <b :key="app.badgeCount">{{ app.badgeCount }}</b>
              <em v-if="app.badgeStatus === 'stale'">stale</em>
            </span>
          </div>

          <div class="rs-shop-product">
            <span class="rs-shop-thumb" aria-hidden="true">
              <svg viewBox="0 0 24 24"><rect x="7" y="5" width="10" height="15" rx="2.4" /><path d="M10 3.2h4M12.8 9l-2.4 3.6h3.2L11.2 16" /></svg>
            </span>
            <span class="rs-shop-name">
              <b>Fuel cell</b>
              <span>{{ formatMoney(PRICE) }}</span>
            </span>
            <span
              class="rs-shop-button"
              :class="{ 'is-pressed': app.pressedTarget === 'add' }"
              data-pointer-target="add"
            >
              Add to cart
            </span>
          </div>

          <div class="rs-shop-summary">
            <Transition name="rs-shop-row">
              <div v-if="app.hasCartLine" class="rs-shop-row">
                <span>Fuel cell <i>× 1</i></span>
                <span>{{ formatMoney(PRICE) }}</span>
              </div>
              <div v-else class="rs-shop-row is-empty">Your cart is empty</div>
            </Transition>

            <Transition name="rs-shop-row">
              <div v-if="app.hasCouponField" class="rs-shop-coupon">
                <span
                  class="rs-shop-field"
                  :class="{ 'is-focused': app.isCouponFocused, 'is-empty': app.couponText === '' }"
                  data-pointer-target="coupon"
                >
                  {{ app.couponText === '' ? 'Coupon code' : app.couponText }}<i v-if="app.isCouponFocused" />
                </span>
                <span
                  class="rs-shop-button is-quiet"
                  :class="{ 'is-pressed': app.pressedTarget === 'apply' }"
                  data-pointer-target="apply"
                >
                  Apply
                </span>
              </div>
            </Transition>

            <div class="rs-shop-row is-total">
              <span>
                Total
                <Transition name="rs-shop-tag">
                  <em v-if="app.isCouponApplied">ORBIT10 −{{ formatMoney(DISCOUNT) }}</em>
                </Transition>
              </span>
              <span :key="total" class="rs-shop-total">{{ formatMoney(total) }}</span>
            </div>
          </div>
        </div>

        <span
          class="rs-pointer"
          :style="{ transform: `translate3d(${pointer.x}px, ${pointer.y}px, 0)` }"
        >
          <i v-if="pointer.clickCount > 0" :key="pointer.clickCount" class="rs-pointer-ring" />
          <svg viewBox="0 0 18 20"><path d="M2.2 1.6 15.4 9.4 9.3 10.9 6.4 16.8Z" /></svg>
          <Transition name="rs-browser-swap" mode="out-in">
            <b :key="assistant" :class="{ 'is-on-left': pointer.isLabelOnLeft }">{{ assistantName }}</b>
          </Transition>
        </span>
        <span class="rs-browser-glow" />
      </div>

      <aside class="rs-devtools">
        <div class="rs-devtools-head">
          <span>{{ panelTitle }}</span>
          <span>{{ actions.length }}</span>
        </div>
        <TransitionGroup name="rs-devtools-row" tag="ol" class="rs-devtools-list">
          <li v-for="action in actions" :key="action.id" :class="{ 'is-earlier': action.isEarlier }">
            <b>{{ action.type }}</b>
            <span>{{ action.note || '\u00a0' }}</span>
          </li>
        </TransitionGroup>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.rs-browser {
  --b-chrome: #f1f1ee;
  --b-chrome-line: #deded9;
  --b-page: #ffffff;
  --b-ink: #16181c;
  --b-muted: #5b5f66;
  --b-faint: #8a8e95;
  --b-line: #e6e6e2;
  --b-field: #f6f6f4;
  --b-control: #d97757;
  --b-control-soft: rgba(217, 119, 87, 0.14);
  --b-control-ink: #8a3d21;

  display: flex;
  flex-direction: column;
  height: 100%;
  border: 1px solid var(--b-chrome-line);
  border-radius: 14px;
  background: var(--b-page);
  color: var(--b-ink);
  font-family: var(--rs-font-body);
  font-size: 12.5px;
  line-height: 1.4;
  overflow: hidden;
}

.rs-browser[data-assistant='chatgpt'] {
  --b-control: #10a37f;
  --b-control-soft: rgba(16, 163, 127, 0.13);
  --b-control-ink: #0b6b54;
}

.dark .rs-browser {
  --b-chrome: #22252b;
  --b-chrome-line: #353941;
  --b-page: #15171b;
  --b-ink: #f2f3f5;
  --b-muted: #a6abb3;
  --b-faint: #7e848e;
  --b-line: #2c2f36;
  --b-field: #1c1f24;
  --b-control-ink: #f0a98f;
}

.dark .rs-browser[data-assistant='chatgpt'] {
  --b-control-ink: #5fd3b4;
}

/* ------------------------------------------------------------ window chrome */

.rs-browser-bar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 38px;
  padding: 0 12px 0 14px;
  background: var(--b-chrome);
  border-bottom: 1px solid var(--b-chrome-line);
}

.rs-browser-dots {
  display: inline-flex;
  gap: 6px;
}

.rs-browser-dots i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--b-chrome-line);
}

.rs-browser-nav,
.rs-browser-tools {
  display: inline-flex;
  gap: 5px;
  color: var(--b-faint);
}

.rs-browser-bar svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-browser-address {
  flex: 1;
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--b-page);
  border: 1px solid var(--b-chrome-line);
  font-family: var(--rs-font-mono);
  font-size: 11px;
  color: var(--b-muted);
}

.rs-browser-tools {
  padding: 5px;
  border-radius: 6px;
  background: var(--b-page);
  color: var(--b-ink);
}

/* Who is driving. The colour is the assistant's own. */
.rs-browser-control {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  height: 26px;
  padding: 0 12px 0 14px;
  background: var(--b-control-soft);
  border-bottom: 1px solid var(--b-chrome-line);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--b-control-ink);
  transition:
    background-color 0.5s ease,
    color 0.5s ease;
}

.rs-browser-control-who {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.rs-browser-control-who .rs-assistant-mark {
  width: 13px;
  height: 13px;
}

.rs-browser-control-live {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--rs-font-mono);
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.rs-browser-control-live i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--b-control);
  animation: rs-browser-live 1.6s ease-in-out infinite;
}

@keyframes rs-browser-live {
  0%,
  100% {
    box-shadow: 0 0 0 0 var(--b-control-soft);
  }
  50% {
    box-shadow: 0 0 0 4px var(--b-control-soft);
  }
}

.rs-browser-swap-enter-active,
.rs-browser-swap-leave-active {
  transition:
    opacity 0.22s ease,
    transform 0.22s ease;
}

.rs-browser-swap-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.rs-browser-swap-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

/* ---------------------------------------------------- the page and DevTools */

.rs-browser-split {
  flex: 1;
  min-height: 0;
  display: flex;
}

.rs-browser-page {
  position: relative;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}

/* The page of a tab an agent controls is ringed in the agent's colour */
.rs-browser-glow {
  position: absolute;
  inset: 0;
  pointer-events: none;
  box-shadow:
    inset 0 0 0 1.5px var(--b-control),
    inset 0 0 18px var(--b-control-soft);
  opacity: 0.7;
  transition: box-shadow 0.5s ease;
  animation: rs-browser-breathe 2.8s ease-in-out infinite;
}

@keyframes rs-browser-breathe {
  50% {
    opacity: 0.35;
  }
}

.rs-shop {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  padding: 10px 14px 12px;
}

/* New code swapped in by the dev server: the page blinks once */
.rs-shop.is-reloaded {
  animation: rs-shop-reload 0.5s ease;
}

@keyframes rs-shop-reload {
  0% {
    opacity: 0.25;
    filter: blur(1.5px);
  }
  100% {
    opacity: 1;
    filter: blur(0);
  }
}

.rs-shop-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--b-line);
}

.rs-shop-brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--rs-font-display);
  font-weight: 600;
  font-size: 13px;
  letter-spacing: -0.01em;
}

.rs-shop-brand svg,
.rs-shop-cart svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-shop-cart {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 5px 3px 8px;
  border: 1px solid var(--b-line);
  border-radius: 999px;
  transition:
    border-color 0.3s ease,
    box-shadow 0.3s ease;
}

.rs-shop-cart b {
  min-width: 17px;
  height: 17px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--b-ink);
  color: var(--b-page);
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  font-weight: 500;
  line-height: 17px;
  text-align: center;
  transition: background-color 0.3s ease;
}

.rs-shop-cart em {
  position: absolute;
  right: calc(100% + 6px);
  top: 50%;
  transform: translateY(-50%);
  padding: 1px 6px;
  border-radius: 5px;
  background: #d8392b;
  color: #ffffff;
  font-family: var(--rs-font-mono);
  font-size: 9.5px;
  font-style: normal;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  animation: rs-shop-pop 0.35s cubic-bezier(0.2, 0.9, 0.25, 1.4) both;
}

.rs-shop-cart.is-stale {
  border-color: #d8392b;
  box-shadow: 0 0 0 3px rgba(216, 57, 43, 0.16);
}

.rs-shop-cart.is-stale b {
  background: #d8392b;
  color: #ffffff;
}

.rs-shop-cart.is-fixed {
  border-color: #2f9e62;
  box-shadow: 0 0 0 3px rgba(47, 158, 98, 0.16);
}

.rs-shop-cart.is-fixed b {
  background: #2f9e62;
  color: #ffffff;
  animation: rs-shop-bump 0.4s ease-out both;
}

@keyframes rs-shop-pop {
  from {
    transform: translateY(-50%) scale(0.5);
    opacity: 0;
  }
}

@keyframes rs-shop-bump {
  0% {
    transform: scale(0.4);
  }
  60% {
    transform: scale(1.25);
  }
  100% {
    transform: scale(1);
  }
}

.rs-shop-product {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border: 1px solid var(--b-line);
  border-radius: 10px;
}

.rs-shop-thumb {
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: var(--rs-orange-soft);
  color: var(--rs-orange);
}

.rs-shop-thumb svg {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-shop-name {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

.rs-shop-name b {
  font-weight: 600;
}

.rs-shop-name span {
  font-family: var(--rs-font-mono);
  font-size: 11px;
  color: var(--b-muted);
}

.rs-shop-button {
  flex: none;
  padding: 6px 11px;
  border-radius: 8px;
  background: var(--b-ink);
  color: var(--b-page);
  font-weight: 600;
  font-size: 11.5px;
  white-space: nowrap;
  transition:
    transform 0.12s ease,
    filter 0.12s ease;
}

.rs-shop-button.is-quiet {
  background: none;
  border: 1px solid var(--b-line);
  color: var(--b-ink);
  padding: 5px 10px;
}

.rs-shop-button.is-pressed {
  transform: scale(0.94);
  filter: brightness(1.5);
}

.rs-shop-button.is-quiet.is-pressed {
  filter: none;
  background: var(--b-field);
}

.rs-shop-summary {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-top: auto;
}

.rs-shop-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.rs-shop-row i {
  font-style: normal;
  color: var(--b-faint);
}

.rs-shop-row > span:last-child {
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
}

.rs-shop-row.is-empty {
  color: var(--b-faint);
}

.rs-shop-row-enter-active {
  transition:
    opacity 0.3s ease,
    transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-shop-row-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.rs-shop-row-leave-active {
  /* A line that is leaving is gone at once: the stage has already faded */
  display: none !important;
  animation: none !important;
  transition: none !important;
}

.rs-shop-coupon {
  display: flex;
  gap: 6px;
}

.rs-shop-field {
  flex: 1;
  min-width: 0;
  padding: 5px 9px;
  border: 1px solid var(--b-line);
  border-radius: 8px;
  background: var(--b-field);
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  white-space: nowrap;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}

.rs-shop-field.is-empty {
  color: var(--b-faint);
}

.rs-shop-field.is-focused {
  border-color: var(--b-ink);
  box-shadow: 0 0 0 3px var(--rs-flash-soft);
}

.rs-shop-field i {
  display: inline-block;
  width: 1.5px;
  height: 12px;
  margin-left: 1px;
  vertical-align: -2px;
  background: var(--b-ink);
  animation: rs-shop-blink 1s steps(2, start) infinite;
}

@keyframes rs-shop-blink {
  to {
    visibility: hidden;
  }
}

.rs-shop-row.is-total {
  padding-top: 8px;
  border-top: 1px solid var(--b-line);
  font-weight: 600;
}

.rs-shop-row.is-total em {
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(47, 158, 98, 0.14);
  color: #23794b;
  font-family: var(--rs-font-mono);
  font-size: 10px;
  font-style: normal;
  font-weight: 500;
}

.dark .rs-shop-row.is-total em {
  color: #6fd39c;
}

.rs-shop-tag-enter-active {
  transition:
    opacity 0.3s ease,
    transform 0.3s cubic-bezier(0.2, 0.9, 0.25, 1.4);
}

.rs-shop-tag-enter-from {
  opacity: 0;
  transform: scale(0.7);
}

.rs-shop-total {
  font-size: 13px !important;
  animation: rs-shop-total 0.45s ease;
}

@keyframes rs-shop-total {
  from {
    opacity: 0;
    transform: translateY(-5px);
  }
}

/* ------------------------------------------------------- the agent's pointer */

.rs-pointer {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 2;
  pointer-events: none;
  transition: transform 0.78s cubic-bezier(0.3, 0.1, 0.2, 1);
  will-change: transform;
}

.rs-pointer svg {
  display: block;
  width: 17px;
  height: 19px;
  margin: -2px 0 0 -2px;
  fill: var(--b-control);
  stroke: #ffffff;
  stroke-width: 1.4;
  stroke-linejoin: round;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.28));
  transition: fill 0.5s ease;
}

.rs-pointer b {
  position: absolute;
  left: 13px;
  top: 15px;
  padding: 1px 7px 2px;
  border-radius: 4px 9px 9px 9px;
  background: var(--b-control);
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 600;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
  transition: background-color 0.5s ease;
}

.rs-pointer b.is-on-left {
  left: auto;
  right: 3px;
  border-radius: 9px 4px 9px 9px;
}

.rs-pointer-ring {
  position: absolute;
  left: -13px;
  top: -13px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 2px solid var(--b-control);
  animation: rs-pointer-ring 0.55s ease-out both;
}

@keyframes rs-pointer-ring {
  from {
    transform: scale(0.25);
    opacity: 1;
  }
  to {
    transform: scale(1.25);
    opacity: 0;
  }
}

/* ------------------------------------------------------------------ DevTools */

.rs-devtools {
  flex: none;
  width: 37%;
  max-width: 190px;
  display: flex;
  flex-direction: column;
  background: var(--rs-panel);
  border-left: 1px solid var(--rs-panel-border);
  color: var(--rs-panel-text);
  font-family: var(--rs-font-mono);
}

.rs-devtools-head {
  flex: none;
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 26px;
  padding: 0 10px;
  border-bottom: 1px solid var(--rs-panel-border);
  font-size: 10px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--rs-panel-label);
}

.rs-devtools-head span:last-child {
  padding: 0 5px;
  border-radius: 4px;
  background: var(--rs-panel-soft);
  color: var(--rs-panel-text);
  letter-spacing: 0;
}

.rs-devtools-list {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow: hidden;
}

.rs-devtools-list li {
  flex: none;
  display: flex;
  flex-direction: column;
  justify-content: center;
  height: 31px;
  margin: 0;
  padding: 0 10px;
  border-bottom: 1px solid var(--rs-panel-border);
  border-left: 2px solid transparent;
  line-height: 1.25;
  white-space: nowrap;
  animation: rs-devtools-flash 1.6s ease-out both;
}

.rs-devtools-list li b {
  font-size: 10.5px;
  font-weight: 500;
  color: var(--rs-panel-bright);
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-devtools-list li span {
  font-size: 9.5px;
  color: var(--rs-panel-label);
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-devtools-list li.is-earlier {
  animation: none;
}

.rs-devtools-list li.is-earlier b {
  color: var(--rs-panel-text);
  opacity: 0.75;
}

@keyframes rs-devtools-flash {
  0% {
    background: rgba(246, 130, 31, 0.34);
    border-left-color: var(--rs-orange);
  }
  100% {
    background: rgba(246, 130, 31, 0);
    border-left-color: var(--rs-orange);
  }
}

.rs-devtools-row-enter-active {
  transition:
    opacity 0.3s ease,
    transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-devtools-row-enter-from {
  opacity: 0;
  transform: translateX(10px);
}

.rs-devtools-row-leave-active {
  /* A line that is leaving is gone at once: the stage has already faded */
  display: none !important;
  animation: none !important;
  transition: none !important;
}

/* A narrow window docks DevTools underneath and keeps the newest two lines in view */
@media (max-width: 560px) {
  .rs-browser-split {
    flex-direction: column;
  }

  .rs-devtools {
    width: auto;
    max-width: none;
    height: 89px;
    border-left: 0;
    border-top: 1px solid var(--rs-panel-border);
  }

  .rs-devtools-list {
    justify-content: flex-end;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-browser-control-live i,
  .rs-browser-glow,
  .rs-shop.is-reloaded,
  .rs-shop-total,
  .rs-shop-field i,
  .rs-pointer-ring,
  .rs-devtools-list li {
    animation: none;
  }

  .rs-pointer {
    transition: none;
  }

  /* A click's ring is a moment, not a mark: a still has none */
  .rs-pointer-ring {
    display: none;
  }
}
</style>
