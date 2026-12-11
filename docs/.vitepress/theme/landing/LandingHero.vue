<script setup lang="ts">
/**
 * The top of the home page: the claim, how to install, where to go next, and the
 * claim shown working (an agent driving an app and reading its state), in every state
 * library the adapters serve and in Rocket State's own.
 */
import { withBase } from 'vitepress';
import { ref } from 'vue';
import InstallTabs from './InstallTabs.vue';
import AgentScene from './scene/AgentScene.vue';
import { useReveal } from './useReveal';

const root = ref<HTMLElement>();
// The hero is on screen when the page is: it arrives at once, and the replay starts when it has
const { hasArrived, wasSeenBefore } = useReveal('hero', root, { isAtTop: true });
</script>

<template>
  <section ref="root" class="rs-lhero" :class="{ 'was-revealed': wasSeenBefore }">
    <div class="rs-lhero-backdrop" aria-hidden="true" />
    <div class="rs-lhero-inner">
      <div class="rs-lhero-copy">
        <h1>
          State your AI can
          <span class="rs-lhero-seen">
            actually see.
            <svg viewBox="0 0 300 14" preserveAspectRatio="none" aria-hidden="true">
              <path d="M3 9.5C52 3.5 104 3 150 6.2S250 10.8 297 4.6" />
            </svg>
          </span>
        </h1>
        <p class="rs-lhero-lede">
          Keep the state library you have. Run one command, and the coding agent driving your app
          reads what every interaction did to your state: what changed, and why.
        </p>
        <InstallTabs />
        <div class="rs-lhero-actions">
          <a class="rs-cta is-primary" :href="withBase('/agent/')">
            Read the Docs
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
          </a>
          <a class="rs-cta" :href="withBase('/learn/quickstart')">Quick Start</a>
        </div>
      </div>
      <AgentScene :can-start="hasArrived" :skips-entrance="wasSeenBefore" />
    </div>
  </section>
</template>
