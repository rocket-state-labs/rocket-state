<script setup lang="ts">
/**
 * The home page, from the top down: the hero, "Launch from any orbit", the live
 * code section, the benchmarks, "Built for the Agentic Era", the way to start,
 * and the footer. Each is a component of its own in this folder.
 */
import LandingBench from './LandingBench.vue';
import LandingEra from './LandingEra.vue';
import LandingFooter from './LandingFooter.vue';
import LandingHero from './LandingHero.vue';
import LandingOrbit from './LandingOrbit.vue';
import LandingStart from './LandingStart.vue';
import LandingSyntax from './LandingSyntax.vue';
</script>

<template>
  <div class="rs-landing-page">
    <LandingHero />
    <LandingOrbit />
    <LandingSyntax />
    <LandingBench />
    <LandingEra />
    <LandingStart />
    <LandingFooter />
  </div>
</template>
