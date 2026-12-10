<script setup lang="ts">
/**
 * "One screen at a time": an app of eight screens, of which five have moved to
 * pods and three have not yet. They move one after another; the app works at
 * every step, which is the point.
 */
import { MIGRATION_GUIDE_COUNT } from '../eraData';

const SCREEN_COUNT = 8;
const SCREENS_MOVED = 5;
</script>

<template>
  <div class="rs-era-adopt">
    <div class="rs-era-adopt-screens">
      <span
        v-for="screen in SCREEN_COUNT"
        :key="screen"
        class="rs-era-adopt-screen"
        :class="{ 'has-moved': screen <= SCREENS_MOVED }"
        :style="{ '--rs-era-step': screen - 1 }"
      >
        <i /><i /><i />
      </span>
    </div>
    <div class="rs-era-adopt-count">
      <b>{{ MIGRATION_GUIDE_COUNT }}</b>
      <span>migration<br />guides</span>
    </div>
  </div>
</template>

<style scoped>
.rs-era-adopt {
  display: flex;
  align-items: center;
  gap: 16px;
  height: 100%;
}

.rs-era-adopt-screens {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 7px;
}

/* A screen of the app: a bar across the top and two lines of content */
.rs-era-adopt-screen {
  display: flex;
  flex-direction: column;
  gap: 3px;
  height: 31px;
  padding: 5px 5px 0;
  border: 1px solid var(--rs-border-strong);
  border-radius: 6px;
  background: var(--rs-paper-tint);
  color: var(--rs-border-strong);
}

.rs-era-adopt-screen i {
  display: block;
  height: 3px;
  border-radius: 2px;
  background: currentColor;
}

.rs-era-adopt-screen i:first-child {
  height: 4px;
  margin-bottom: 1px;
}

.rs-era-adopt-screen i:last-child {
  width: 60%;
}

.rs-era-adopt-screen.has-moved {
  border-color: var(--rs-orange);
  background: var(--rs-orange-soft);
  color: var(--rs-orange);
}

.is-playing .rs-era-adopt-screen.has-moved {
  animation: rs-era-adopt-move 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.3) backwards;
  animation-delay: calc(var(--rs-era-wait, 0s) + var(--rs-era-step) * 0.15s);
}

@keyframes rs-era-adopt-move {
  from {
    border-color: var(--rs-border-strong);
    background: var(--rs-paper-tint);
    color: var(--rs-border-strong);
    transform: scale(0.94);
  }
}

.rs-era-adopt-count {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}

.rs-era-adopt-count b {
  font-family: var(--rs-font-display);
  font-size: 34px;
  font-weight: 600;
  letter-spacing: -0.04em;
  line-height: 1;
  color: var(--rs-text);
}

.rs-era-adopt-count span {
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  line-height: 1.35;
  color: var(--rs-text-faint);
}
</style>
