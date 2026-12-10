<script setup lang="ts">
/**
 * "The React you already run": the versions the whole suite is run against, on
 * one line, checked off from the oldest to the newest, and the three other
 * places it is tested under them.
 */
import RuntimeLogo from '../../orbit/RuntimeLogo.vue';
import { REACT_VERSIONS } from '../eraData';

const lastStep = Math.max(1, REACT_VERSIONS.length - 1);
</script>

<template>
  <div class="rs-era-react" :style="{ '--rs-era-steps': lastStep }">
    <div class="rs-era-react-rail">
      <i class="rs-era-react-line" />
      <span
        v-for="(version, index) in REACT_VERSIONS"
        :key="version"
        class="rs-era-react-stop"
        :style="{ '--rs-era-step': index }"
      >
        <i><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.8 6.3 5 8.5l4.2-4.8" /></svg></i>
        <b>{{ version }}</b>
      </span>
    </div>
    <div class="rs-era-react-also">
      <span><RuntimeLogo runtime="react-native" />React Native</span>
      <span><RuntimeLogo runtime="next" />Next.js</span>
      <span>
        <svg class="rs-era-react-bolt" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M9.2 1.8 3.6 9h3.9l-.7 5.2L12.4 7H8.5Z" />
        </svg>
        Compiler
      </span>
    </div>
  </div>
</template>

<style scoped>
.rs-era-react {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  height: 100%;
}

.rs-era-react-rail {
  position: relative;
  display: flex;
  justify-content: space-between;
  padding: 0 4px;
}

/* The line the versions stand on, from the first to the last */
.rs-era-react-line {
  position: absolute;
  left: 14px;
  right: 14px;
  top: 9px;
  height: 2px;
  border-radius: 2px;
  background: var(--rs-orange);
  transform-origin: left center;
}

.rs-era-react-stop {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  min-width: 20px;
}

.rs-era-react-stop i {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--rs-orange);
  box-shadow: 0 0 0 3px var(--rs-paper);
}

.rs-era-react-stop svg {
  width: 11px;
  height: 11px;
  fill: none;
  stroke: #16181c;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-era-react-stop b {
  font-family: var(--rs-font-mono);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  color: var(--rs-text);
}

.is-playing .rs-era-react-line {
  animation: rs-era-react-line 0.9s cubic-bezier(0.4, 0, 0.3, 1) backwards;
  animation-delay: var(--rs-era-wait, 0s);
}

.is-playing .rs-era-react-stop i {
  animation: rs-era-react-stop 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.5) backwards;
  animation-delay: calc(var(--rs-era-wait, 0s) + var(--rs-era-step) / var(--rs-era-steps) * 0.9s);
}

@keyframes rs-era-react-line {
  from {
    transform: scaleX(0);
  }
}

@keyframes rs-era-react-stop {
  from {
    background: var(--rs-border-strong);
    transform: scale(0.5);
  }
}

.rs-era-react-also {
  display: flex;
  justify-content: space-between;
  gap: 6px;
}

.rs-era-react-also span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--rs-text-muted);
  white-space: nowrap;
}

.rs-era-react-also .rs-runtime-logo,
.rs-era-react-bolt {
  width: 15px;
  height: 15px;
}

.rs-era-react-bolt {
  fill: var(--rs-orange);
}

.is-playing .rs-era-react-also span {
  animation: rs-era-react-also 0.4s ease backwards;
  animation-delay: calc(var(--rs-era-wait, 0s) + 0.95s);
}

.is-playing .rs-era-react-also span:nth-child(2) {
  animation-delay: calc(var(--rs-era-wait, 0s) + 1.05s);
}

.is-playing .rs-era-react-also span:nth-child(3) {
  animation-delay: calc(var(--rs-era-wait, 0s) + 1.15s);
}

@keyframes rs-era-react-also {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}
</style>
