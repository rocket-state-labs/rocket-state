<script setup lang="ts">
/**
 * The home page's six proofs on a doc page: the same tiles, each with its small
 * picture, all lit. A tile's picture plays when the tile first comes on screen.
 */
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import type { Component } from 'vue';
import EraTile from '../landing/era/EraTile.vue';
import { PROOFS } from '../landing/era/eraData';
import type { ProofId } from '../landing/era/eraData';
import AdoptVisual from '../landing/era/visuals/AdoptVisual.vue';
import AgentVisual from '../landing/era/visuals/AgentVisual.vue';
import OriginVisual from '../landing/era/visuals/OriginVisual.vue';
import PackageVisual from '../landing/era/visuals/PackageVisual.vue';
import ReactVisual from '../landing/era/visuals/ReactVisual.vue';
import TuningVisual from '../landing/era/visuals/TuningVisual.vue';

const VISUALS: Record<ProofId, Component> = {
  adopt: AdoptVisual,
  react: ReactVisual,
  origin: OriginVisual,
  tuning: TuningVisual,
  package: PackageVisual,
  agent: AgentVisual,
};

/** The agent first, as on the home page's headline; then what the code is like; then adoption. */
const ORDER: ProofId[] = ['agent', 'origin', 'tuning', 'package', 'adopt', 'react'];
const proofs = ORDER.flatMap((id) => PROOFS.filter((proof) => proof.id === id));

const root = ref<HTMLElement>();
const playCounts = reactive<Record<string, number>>({});
let observer: IntersectionObserver | undefined;

onMounted(() => {
  const tiles = Array.from(root.value?.querySelectorAll<HTMLElement>('[data-proof]') ?? []);
  if (
    typeof IntersectionObserver === 'undefined' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.proof;
        if (entry.isIntersecting && id !== undefined) {
          playCounts[id] = 1;
          observer?.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.5 },
  );
  for (const tile of tiles) {
    observer.observe(tile);
  }
});

onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <div ref="root" class="rs-visual vp-raw rs-proof-tiles">
    <EraTile
      v-for="proof in proofs"
      :key="proof.id"
      :proof="proof"
      :visual="VISUALS[proof.id]"
      :is-lit="true"
      :arrives-after="0.1"
      :play-count="playCounts[proof.id] ?? 0"
    />
  </div>
</template>
