<script setup lang="ts">
/** A live cart beside a recreation of the Redux DevTools inspector. See `demos/DevtoolsDemo.tsx`. */
import ReactDemo from './ReactDemo.vue';
</script>

<template>
  <figure class="rs-demo-figure">
    <ReactDemo name="devtools" :min-height="340" />
    <figcaption>
      A recreation of the Redux DevTools inspector, fed by Rocket State's own reports as you use the
      cart. It is not the extension itself.
    </figcaption>
  </figure>
</template>
