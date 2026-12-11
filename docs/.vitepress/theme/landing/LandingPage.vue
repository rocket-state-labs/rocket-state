<script setup lang="ts">
/**
 * The home page, from the top down. First the agent tooling, for any state library: the
 * hero, the code that connects the reader's library, one session for every store, and the
 * releases each adapter is tested on. Then the turn to Rocket State's own engine, and its
 * sections: the live code, the benchmarks, where it runs, and why. Last the two ways in, and
 * the footer. Each is a component of its own in this folder.
 */
import LandingBench from './LandingBench.vue';
import LandingEngine from './LandingEngine.vue';
import LandingEra from './LandingEra.vue';
import LandingFlight from './LandingFlight.vue';
import LandingFooter from './LandingFooter.vue';
import LandingHero from './LandingHero.vue';
import LandingMission from './LandingMission.vue';
import LandingOrbit from './LandingOrbit.vue';
import LandingStart from './LandingStart.vue';
import LandingStores from './LandingStores.vue';
import LandingSyntax from './LandingSyntax.vue';
</script>

<template>
  <div class="rs-landing-page">
    <LandingHero />
    <LandingStores />
    <LandingMission />
    <LandingFlight />
    <LandingEngine />
    <LandingSyntax />
    <LandingBench />
    <LandingOrbit />
    <LandingEra />
    <LandingStart />
    <LandingFooter />
  </div>
</template>
