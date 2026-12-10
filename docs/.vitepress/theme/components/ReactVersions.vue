<script setup lang="ts">
/**
 * The React versions the whole suite runs against, on one line, checked off from
 * the oldest to the newest, and after them the one that does not exist yet: each
 * new release is tested the day it appears. The versions are read from the script
 * that runs the gates.
 */
import { REACT_VERSIONS } from '../landing/era/eraData';

const lastStep = REACT_VERSIONS.length;
</script>

<template>
  <figure class="rs-visual vp-raw rs-versions" :style="{ '--rs-version-steps': lastStep }">
    <div class="rs-versions-rail">
      <i class="rs-versions-line" />
      <span
        v-for="(version, index) in REACT_VERSIONS"
        :key="version"
        class="rs-versions-stop"
        :style="{ '--rs-version-step': index }"
      >
        <i><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.8 6.3 5 8.5l4.2-4.8" /></svg></i>
        <b>React {{ version }}</b>
        <small>the full suite, on every change</small>
      </span>
      <span class="rs-versions-stop is-next" :style="{ '--rs-version-step': lastStep }">
        <i />
        <b>The next one</b>
        <small>tested the day it is released</small>
      </span>
    </div>
  </figure>
</template>
